import { ORDERED_STEPS, detectStep, recordedStatusNote, recordedStep } from "@/lib/tracking-steps";
import { totalAfterWallet, walletCreditOf } from "@/lib/order-credit";
import type { Metadata } from "next";
import { cache } from "react";
import { formatRupees } from "@/lib/money";
import { getCurrentUser } from "@/lib/current-user";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { storeConfig } from "@/config/storeConfig";
import { listReturnRequests, syncExchangePayment } from "@/lib/medusa-returns";
import { eligibility, reasonLabel, STATUS_LABELS, type ReturnRequestStatus } from "@/lib/return-requests";
import { getShiprocketToken } from "@/lib/shiprocket-token";
import CancelOrderPanel from "@/components/orders/CancelOrderPanel";
import CancellationBanner from "@/components/orders/CancellationBanner";
import { invoiceInfo } from "@/lib/invoice-kind";
import { fetchCancellationPreview } from "@/lib/medusa-cancellation";
import { listCreditNotes } from "@/lib/medusa-credit-notes";
import { PRIVATE_ROBOTS } from "@/lib/seo";

/* ── Medusa types ─────────────────────────────────────────── */

interface MedusaOrderItem {
  id: string;
  title: string;
  /** For example "Pair" or "With silver chain". */
  variant_title?: string | null;
  quantity: number;
  unit_price: number;
  total: number;
  thumbnail: string | null;
}

interface MedusaShippingAddress {
  first_name: string | null;
  last_name: string | null;
  address_1: string | null;
  address_2: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  phone: string | null;
}

interface MedusaOrder {
  id: string;
  display_id: number;
  customer_id: string | null;
  status: string;
  payment_status: string;
  fulfillment_status: string;
  total: number;
  subtotal: number;
  /** Price of the items before any discount, without shipping. */
  item_subtotal?: number;
  discount_total?: number;
  tax_total: number;
  /** The Cash on Delivery charge, or zero for prepaid orders. */
  shipping_total: number;
  /** All credit lines on the order; `total` is already net of them. Only the wallet's count as wallet credit (see lib/order-credit). */
  credit_line_total?: number;
  credit_lines?: { amount?: number | string | null; reference?: string | null }[];
  currency_code: string;
  created_at: string;
  items: MedusaOrderItem[];
  shipping_address: MedusaShippingAddress | null;
  metadata?: {
    shiprocket_shipment_id?: string;
    awb_code?: string;
    courier_name?: string;
    dispatch_state?: string;
    invoice_number?: string;
    invoice_date?: string;
    shiprocket_status?: string;
    shiprocket_status_updated_at?: string;
    /** Set on the order sent to replace an item in an exchange. */
    replacement_for_order?: string;
  };
}

/* ── Shiprocket tracking types ────────────────────────────── */

interface TrackActivity {
  date: string;
  status: string;
  activity: string;
  location: string;
}

interface ShiprocketTrackingResponse {
  tracking_data?: {
    track_status: number;
    shipment_status: number;
    shipment_track?: Array<{
      current_status: string;
      courier_name: string;
      awb_code: string;
    }>;
    shipment_track_activities?: TrackActivity[];
  };
}

/* ── Data fetching ────────────────────────────────────────── */

const ADMIN_BASE = (
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ?? "http://localhost:9000"
).replace(/\/$/, "");

// Cached per request: the page and its title share one fetch.
const fetchOrder = cache(async function fetchOrder(orderId: string): Promise<MedusaOrder | null> {
  const key = process.env.MEDUSA_ADMIN_API_KEY;
  if (!key) return null;
  try {
    // customer_id isn't in Medusa's default retrieve fields, request it
    // explicitly so ownership can be verified before rendering the order.
    const res = await fetch(`${ADMIN_BASE}/admin/orders/${orderId}?fields=+customer_id,+credit_line_total,+item_subtotal,+discount_total,*credit_lines`, {
      // Secret API keys (sk_...) authenticate via HTTP Basic, not this header.
      headers: { Authorization: `Basic ${key}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json() as { order?: MedusaOrder };
    return data.order ?? null;
  } catch {
    return null;
  }
});

async function fetchTracking(awbCode: string): Promise<TrackActivity[]> {
  const token = await getShiprocketToken();
  if (!token) return [];
  try {
    const res = await fetch(
      `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(awbCode)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }
    );
    if (!res.ok) return [];
    const data = await res.json() as ShiprocketTrackingResponse;
    return data.tracking_data?.shipment_track_activities ?? [];
  } catch {
    return [];
  }
}

/* ── Metadata ─────────────────────────────────────────────── */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  // The order number only for its owner; anyone else gets a plain title (the page itself is a 404 for them).
  const user = await getCurrentUser();
  const order = user ? await fetchOrder(id) : null;
  const owner = order && order.customer_id === user?.publicMetadata?.medusaCustomerId;
  return { title: owner ? `Order #${order.display_id}` : "Order", robots: PRIVATE_ROBOTS };
}

/* ── Helpers ──────────────────────────────────────────────── */

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Medusa v2 returns order amounts in rupees, not paise. */
function formatAmount(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function TrackingTimeline({
  activities,
  recordedStatus,
  recordedAt,
  awbCode,
  courierName,
}: {
  activities: TrackActivity[];
  awbCode: string;
  courierName?: string;
  /** The courier's latest status as our order recorded it, used when the courier's feed has nothing. */
  recordedStatus?: string | null;
  recordedAt?: string | null;
}) {
  // Determine how far along the canonical steps we are
  const feedStep = activities.length > 0
    ? Math.max(...activities.map((a) => detectStep(a.status ?? a.activity)))
    : 0;
  const latestStep = Math.max(feedStep, recordedStep(recordedStatus));

  return (
    <div className="rounded-2xl border border-[#E1E1E1] overflow-hidden">
      {/* Header */}
      <div className="bg-[#F7F7F7] px-5 py-3 flex items-center justify-between flex-wrap gap-2">
        <p className="font-sans font-medium text-[12px] text-[#626262] uppercase tracking-wider">
          Shipment Tracking
        </p>
        <div className="flex items-center gap-3">
          {courierName && (
            <span className="font-sans text-[12px] text-[#626262]">{courierName}</span>
          )}
          <span className="font-mono text-[12px] text-black font-medium">{awbCode}</span>
        </div>
      </div>

      {/* Canonical step progress bar */}
      <div className="px-5 py-5 border-b border-[#F0F0F0]">
        <div className="flex items-start gap-0">
          {ORDERED_STEPS.map((step, i) => {
            const done = i <= latestStep;
            const active = i === latestStep;
            const isLast = i === ORDERED_STEPS.length - 1;
            return (
              <div key={step.label} className="flex-1 flex flex-col items-center gap-1.5 relative">
                {/* Connector line before this dot (except first) */}
                {i > 0 && (
                  <div
                    className={`absolute left-0 top-[10px] w-1/2 h-[2px] -translate-x-0 ${
                      done ? "bg-black" : "bg-[#E1E1E1]"
                    }`}
                    style={{ right: "50%", left: "0" }}
                  />
                )}
                {/* Connector line after this dot (except last) */}
                {!isLast && (
                  <div
                    className={`absolute top-[10px] h-[2px] ${i < latestStep ? "bg-black" : "bg-[#E1E1E1]"}`}
                    style={{ left: "50%", right: "0" }}
                  />
                )}
                {/* Dot */}
                <div
                  className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-colors duration-300 ${
                    done
                      ? active
                        ? "bg-black ring-4 ring-black/10"
                        : "bg-black"
                      : "bg-white border-2 border-[#CFCFCF]"
                  }`}
                >
                  {done && (
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  )}
                </div>
                <span
                  className={`text-center font-sans text-[10px] leading-tight ${
                    active ? "text-black font-medium" : done ? "text-[#626262]" : "text-[#CFCFCF]"
                  }`}
                  style={{ maxWidth: 60 }}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detailed activity log */}
      {activities.length > 0 ? (
        <div className="divide-y divide-[#F7F7F7]">
          {[...activities].reverse().map((a, i) => (
            <div key={i} className="flex gap-4 px-5 py-3.5">
              <div className="flex-shrink-0 w-1.5 flex flex-col items-center pt-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-[#909090]" />
                {i < activities.length - 1 && (
                  <div className="w-px flex-1 bg-[#E1E1E1] mt-1" />
                )}
              </div>
              <div className="flex-1 pb-1">
                <p className="font-sans font-medium text-[13px] text-black">
                  {a.activity || a.status}
                </p>
                <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                  {a.location && (
                    <span className="font-sans text-[11px] text-[#6F6F6F]">{a.location}</span>
                  )}
                  <span className="font-sans text-[11px] text-[#6F6F6F]">{a.date}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="px-5 py-6 text-center">
          <p className="font-sans text-[13px] text-[#6F6F6F]">
            {recordedStatusNote(recordedStatus, recordedAt) ?? "Tracking details will appear once the parcel is handed to the courier."}
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Page ─────────────────────────────────────────────────── */

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  // Razorpay brings the customer back here after paying an exchange's difference.
  const query = await searchParams;
  const returnedFor = typeof query.exchange === "string" ? query.exchange : null;
  const razorpayStatus = typeof query.razorpay_payment_link_status === "string" ? query.razorpay_payment_link_status : null;

  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const order = await fetchOrder(id);
  if (!order) notFound();

  // Ownership check, fetchOrder uses the Admin API, which will happily
  // return any order regardless of who's asking. Without this, any signed-in
  // user could view any other customer's order (items, address, phone) just
  // by guessing or enumerating order IDs.
  const medusaCustomerId = user.publicMetadata?.medusaCustomerId as string | undefined;
  if (!medusaCustomerId || order.customer_id !== medusaCustomerId) notFound();

  const awbCode = order.metadata?.awb_code;
  const courierName = order.metadata?.courier_name;
  const activities = awbCode ? await fetchTracking(awbCode) : [];

  let requests = (await listReturnRequests(medusaCustomerId, order.id)) ?? [];
  // An exchange waiting for its payment is checked with Razorpay now, so a payment
  // made a moment ago shows at once instead of waiting for the webhook.
  const waitingForPayment = requests.filter((request) => request.status === "pending_fee");
  if (waitingForPayment.length > 0) {
    const checked = await Promise.all(waitingForPayment.map((request) => syncExchangePayment(request.id)));
    if (checked.some(Boolean)) requests = (await listReturnRequests(medusaCustomerId, order.id)) ?? requests;
  }
  const creditNotes = (await listCreditNotes(order.id)) ?? [];
  // Once a parcel has been delivered, or is coming back to us, it can no longer be cancelled:
  // the return and exchange terms below take over.
  const courierStatus = String(order.metadata?.shiprocket_status ?? "").trim().toUpperCase();
  const delivered = courierStatus === "DELIVERED" || courierStatus.startsWith("RTO");
  // What this customer can do about cancelling, and what happened if they did.
  const preview = await fetchCancellationPreview(order.id, medusaCustomerId);
  const isCancelled = order.status === "canceled";
  const invoice = invoiceInfo(order.metadata);
  const requestability = eligibility(order, storeConfig.policy);
  const canRequest = !requestability.closedReason;

  const fullName = [
    order.shipping_address?.first_name,
    order.shipping_address?.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="max-w-screen-lg mx-auto px-6 lg:px-10 py-12">

      {/* Order title + status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-8">
        <div>
          <p className="font-sans font-light tracking-[0.3em] uppercase text-[0.78rem] text-[#6F6F6F] mb-0.5">
            Order
          </p>
          <h1 className="font-sans font-medium text-[24px] text-black flex items-center gap-3 flex-wrap">
            #{order.display_id}
            {isCancelled && (
              <span className="rounded-full border border-[#FECACA] bg-[#FFF0F0] px-3 py-1 font-sans text-[11px] font-medium uppercase tracking-wider text-[#B91C1C]">
                Cancelled
              </span>
            )}
          </h1>
          <p className="font-sans text-[13px] text-[#6F6F6F] mt-0.5">
            Placed {formatDate(order.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-sans font-semibold text-[22px] text-black">
            {formatAmount(totalAfterWallet(order))}
          </span>
          <Link
            href={`/orders/${order.id}/invoice`}
            className="font-sans text-[13px] text-black underline underline-offset-2 hover:text-[#626262] transition-colors duration-200"
          >
            {invoice.kind === "tax_invoice" ? "View Tax Invoice" : "View Receipt"}
          </Link>
        </div>
      </div>

      {isCancelled &&
        (preview?.cancellation ? (
          <CancellationBanner
            summary={preview.cancellation}
            eta={preview.eta}
            validMonths={preview.wallet_valid_months}
          />
        ) : (
          <p className="mb-6 rounded-2xl border border-[#E1E1E1] bg-[#FAFAFA] px-5 py-4 font-sans text-[14px] text-[#444]">
            This order was cancelled. If you paid online, your refund is handled by our team and
            reaches you within a few working days.
          </p>
        ))}

      <div className="flex flex-col lg:flex-row gap-6">

        {/* Left column */}
        <div className="flex-1 flex flex-col gap-6">

          {/* Cancelling: the window, or why it is no longer possible */}
          {preview && !isCancelled && !delivered && <CancelOrderPanel orderId={order.id} preview={preview} />}

          {order.metadata?.replacement_for_order && (
            <p className="rounded-2xl border border-[#E1E1E1] bg-[#FAFAFA] px-5 py-4 font-sans text-[13px] text-[#444]">
              This is the replacement we are sending for your exchange. It is already paid for.{" "}
              <Link href={`/orders/${order.metadata.replacement_for_order}`} className="text-black underline underline-offset-2">
                See the original order
              </Link>
            </p>
          )}

          {/* Tracking timeline, only when AWB exists */}
          {awbCode && (
            <TrackingTimeline
              activities={activities}
              awbCode={awbCode}
              courierName={courierName}
              recordedStatus={order.metadata?.shiprocket_status}
              recordedAt={order.metadata?.shiprocket_status_updated_at}
            />
          )}

          {/* Reviews: once the parcel has reached the customer */}
          {courierStatus === "DELIVERED" && !isCancelled && (
            <div className="rounded-2xl border border-[#E1E1E1] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-sans font-medium text-[14px] text-black">How are you finding it?</p>
                <p className="font-sans text-[13px] text-[#6F6F6F]">Rate your pieces, add photos, or change a review you left.</p>
              </div>
              <Link
                href={`/orders/${order.id}/review`}
                className="rounded-full bg-black px-5 py-2.5 font-sans text-[13px] font-medium text-white hover:bg-[#1a1a1a] transition-colors duration-200"
              >
                Rate &amp; review
              </Link>
            </div>
          )}

          {/* Returns and exchanges */}
          {(requests.length > 0 || canRequest) && (
            <div className="rounded-2xl border border-[#E1E1E1] overflow-hidden">
              <div className="bg-[#F7F7F7] px-5 py-3 flex items-center justify-between gap-3">
                <p className="font-sans font-medium text-[12px] text-[#626262] uppercase tracking-wider">
                  Returns and exchanges
                </p>
                {canRequest && (
                  <Link
                    href={`/orders/${order.id}/return`}
                    className="font-sans text-[12px] text-black underline underline-offset-2 hover:text-[#626262] transition-colors duration-200"
                  >
                    Request a return or exchange
                  </Link>
                )}
              </div>
              {requests.length === 0 ? (
                <p className="px-5 py-4 font-sans text-[13px] text-[#6F6F6F]">
                  No requests for this order yet.
                </p>
              ) : (
                <div className="divide-y divide-[#F5F5F5]">
                  {requests.map((request) => (
                    <div key={request.id} className="px-5 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-sans text-[14px] text-black capitalize">
                          {request.type} · {reasonLabel(request.reason)}
                        </p>
                        <span
                          className={`rounded-full px-3 py-1 font-sans text-[11px] ${
                            request.status === "approved"
                              ? "bg-[#E8F7DD] text-[#2F7A06]"
                              : request.status === "rejected"
                              ? "bg-[#FFF1F1] text-[#B42318]"
                              : request.status === "pending_fee"
                              ? "bg-[#FFF6E5] text-[#8A5A00]"
                              : "bg-[#F0F0F0] text-[#626262]"
                          }`}
                        >
                          {STATUS_LABELS[request.status as ReturnRequestStatus] ?? request.status}
                        </span>
                      </div>
                      <p className="mt-1 font-sans text-[12px] text-[#6F6F6F]">
                        {request.items.map((item) => `${item.quantity} × ${item.title}`).join(", ")}
                      </p>
                      {request.exchange?.replacementTitle && (
                        <p className="mt-1 font-sans text-[12px] text-[#626262]">
                          Exchange for: {request.exchange.replacementTitle}
                        </p>
                      )}
                      {request.status === "pending_fee" && returnedFor === request.id && razorpayStatus === "paid" ? (
                        <p className="mt-2 font-sans text-[12px] text-[#626262]" data-testid="payment-confirming">
                          Thank you, we have your payment. We are confirming it with the bank, and will book the courier as soon as it is
                          confirmed. This usually takes a minute: refresh this page to see it.
                        </p>
                      ) : request.status === "pending_fee" && request.exchange?.feeLinkUrl && (
                        <a
                          href={request.exchange.feeLinkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-block rounded-full bg-black px-5 py-2 font-sans text-[12px] text-white"
                        >
                          Pay {formatRupees(request.exchange.amountDue ?? 0)} to confirm your exchange
                        </a>
                      )}
                      {/* A paid difference is always acknowledged, whatever happens next (the pickup may still be with our team). */}
                      {request.exchange?.feePaid && !request.exchange.feeRefunded && request.status !== "approved" && (
                        request.status === "rejected" ? (
                          // Declined after paying: the refund is on its way (the backend retries until Razorpay takes it).
                          <p className="mt-1 font-sans text-[12px] text-[#626262]" data-testid="payment-refunding">
                            The {formatRupees(request.exchange.amountDue ?? 0)} you paid for this exchange is being refunded to your
                            original payment method.
                          </p>
                        ) : (
                          <p className="mt-1 font-sans text-[12px] text-[#2F7A06]" data-testid="payment-received">
                            Payment of {formatRupees(request.exchange.amountDue ?? 0)} received. Thank you.
                          </p>
                        )
                      )}
                      {request.exchange?.feeRefunded && (
                        <p className="mt-1 font-sans text-[12px] text-[#2F7A06]" data-testid="payment-refunded">
                          The {formatRupees(request.exchange.amountDue ?? 0)} you paid for this exchange has been refunded to your original
                          payment method. It can take 5 to 7 working days to show.
                        </p>
                      )}
                      {request.status === "reverse_pickup_scheduled" && (
                        <p className="mt-1 font-sans text-[12px] text-[#626262]">
                          The courier will collect your item
                          {request.reverseAwb ? ` (tracking number ${request.reverseAwb})` : ""}. Please hand it over in its original box.
                        </p>
                      )}
                      {request.status === "awaiting_inspection" && (
                        <p className="mt-1 font-sans text-[12px] text-[#626262]">
                          Your item reached us and is being checked. We will message you as soon as it is done.
                        </p>
                      )}
                      {request.status === "approved" && request.creditAmount ? (
                        <p className="mt-1 font-sans text-[12px] text-[#2F7A06]">
                          {formatRupees(request.creditAmount)} added to your wallet as store credit.
                        </p>
                      ) : null}
                      {request.status === "approved" && request.exchange?.replacementOrderId && (
                        <p className="mt-1 font-sans text-[12px] text-[#2F7A06]">
                          Your replacement is on its way:{" "}
                          <Link href={`/orders/${request.exchange.replacementOrderId}`} className="underline underline-offset-2">
                            see the replacement order
                          </Link>
                          .
                        </p>
                      )}
                      {request.resolutionNote && (
                        <p className="mt-1 font-sans text-[12px] text-[#626262]">{request.resolutionNote}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* GST credit notes: the documents that reverse part of the tax invoice */}
          {creditNotes.length > 0 && (
            <div className="rounded-2xl border border-[#E1E1E1] overflow-hidden">
              <div className="bg-[#F7F7F7] px-5 py-3">
                <p className="font-sans font-medium text-[12px] text-[#626262] uppercase tracking-wider">Credit notes</p>
              </div>
              <div className="divide-y divide-[#F5F5F5]">
                {creditNotes.map((note) => (
                  <div key={note.id} className="flex items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="font-sans text-[14px] text-black">{note.number}</p>
                      <p className="font-sans text-[12px] text-[#6F6F6F]">
                        Against invoice {note.originalInvoiceNumber} · {formatRupees(note.total)}
                      </p>
                    </div>
                    <a
                      href={`/orders/${order.id}/credit-notes/${note.id}/pdf`}
                      className="font-sans text-[12px] text-black underline underline-offset-2 hover:text-[#626262]"
                    >
                      Download PDF
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Order items */}
          <div className="rounded-2xl border border-[#E1E1E1] overflow-hidden">
            <div className="bg-[#F7F7F7] px-5 py-3">
              <p className="font-sans font-medium text-[12px] text-[#626262] uppercase tracking-wider">
                Items ({order.items?.length ?? 0})
              </p>
            </div>
            <div className="divide-y divide-[#F5F5F5]">
              {order.items?.map((item) => (
                <div key={item.id} className="flex gap-4 px-5 py-4 items-center">
                  {item.thumbnail ? (
                    <div className="relative w-14 h-14 flex-shrink-0 rounded-xl overflow-hidden bg-[#F9F9F9] border border-[#E1E1E1]">
                      <Image
                        src={item.thumbnail}
                        alt={item.title}
                        fill
                        className="object-contain p-1.5"
                        sizes="56px"
                      />
                    </div>
                  ) : (
                    <div className="w-14 h-14 flex-shrink-0 rounded-xl bg-[#F0F0F0] flex items-center justify-center">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#CFCFCF" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                        <line x1="7" y1="7" x2="7.01" y2="7" />
                      </svg>
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-sans font-normal text-[14px] text-black truncate">
                      {item.title}
                    </p>
                    {item.variant_title && item.variant_title !== "Default Title" && item.variant_title !== item.title && (
                      <p className="font-sans text-[12px] text-[#6F6F6F] mt-0.5">{item.variant_title}</p>
                    )}
                    <p className="font-sans text-[12px] text-[#6F6F6F] mt-0.5">
                      Qty: {item.quantity}
                    </p>
                  </div>
                  <span className="font-sans font-medium text-[14px] text-black flex-shrink-0">
                    {item.unit_price === 0 ? "Free" : formatAmount(item.unit_price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right column, order summary */}
        <div className="lg:w-[300px] flex flex-col gap-5">

          {/* Price breakdown */}
          <div className="rounded-2xl border border-[#E1E1E1] overflow-hidden">
            <div className="bg-[#F7F7F7] px-5 py-3">
              <p className="font-sans font-medium text-[12px] text-[#626262] uppercase tracking-wider">
                Price Summary
              </p>
            </div>
            <div className="px-5 py-4 flex flex-col gap-2.5 font-sans text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#626262]">Subtotal</span>
                <span className="text-black">{formatAmount(order.item_subtotal ?? order.subtotal)}</span>
              </div>
              {(order.discount_total ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#626262]">Discount</span>
                  <span className="text-black">− {formatAmount(order.discount_total ?? 0)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#626262]">Tax</span>
                <span className="text-black">{formatAmount(order.tax_total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#626262]">{order.shipping_total === 0 ? "Shipping" : "Cash on Delivery charge"}</span>
                {order.shipping_total === 0
                  ? <span className="font-medium" style={{ color: "#47B10A" }}>Free</span>
                  : <span className="text-black">{formatAmount(order.shipping_total)}</span>}
              </div>
              {walletCreditOf(order) > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#626262]">Wallet credit</span>
                  <span className="font-medium" style={{ color: "#47B10A" }}>− {formatRupees(walletCreditOf(order))}</span>
                </div>
              )}
              <div className="h-px bg-[#F0F0F0] my-0.5" />
              <div className="flex justify-between">
                <span className="font-semibold text-black">Total</span>
                <span className="font-semibold text-[16px] text-black">{formatAmount(totalAfterWallet(order))}</span>
              </div>
            </div>
          </div>

          {/* Shipping address */}
          {order.shipping_address && (
            <div className="rounded-2xl border border-[#E1E1E1] overflow-hidden">
              <div className="bg-[#F7F7F7] px-5 py-3">
                <p className="font-sans font-medium text-[12px] text-[#626262] uppercase tracking-wider">
                  Delivery Address
                </p>
              </div>
              <div className="px-5 py-4 font-sans text-[13px] text-[#626262] leading-relaxed">
                {fullName && <p className="text-black font-medium">{fullName}</p>}
                {order.shipping_address.address_1 && <p>{order.shipping_address.address_1}</p>}
                {order.shipping_address.address_2 && <p>{order.shipping_address.address_2}</p>}
                <p>
                  {[
                    order.shipping_address.city,
                    order.shipping_address.province,
                    order.shipping_address.postal_code,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {order.shipping_address.phone && (
                  <p className="mt-1.5">{order.shipping_address.phone}</p>
                )}
              </div>
            </div>
          )}

          {/* AWB chip when no full timeline */}
          {awbCode && activities.length === 0 && (
            <div className="rounded-2xl border border-[#E1E1E1] px-5 py-4">
              <p className="font-sans font-medium text-[12px] text-[#626262] uppercase tracking-wider mb-2">
                AWB / Tracking No.
              </p>
              <p className="font-mono font-medium text-[14px] text-black">{awbCode}</p>
              {courierName && (
                <p className="font-sans text-[12px] text-[#6F6F6F] mt-0.5">via {courierName}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Back link */}
      <div className="mt-10 pt-6 border-t border-[#F0F0F0]">
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 font-sans text-[13px] text-[#626262] hover:text-black transition-colors duration-200"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back to Orders
        </Link>
      </div>
    </div>
  );
}
