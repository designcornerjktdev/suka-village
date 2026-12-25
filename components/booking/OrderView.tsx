"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarPlus, Check, Clock, Copy, CreditCard, FileDown, Hourglass, LoaderCircle, Mail, MapPin, MessageCircle, RotateCcw } from "lucide-react";
import { place, waHref } from "@/content/site";
import { fill, getDict, guestsText, nightsText } from "@/content/dict";
import { tokenQuery } from "@/lib/booking/client";
import { localePath, type Locale } from "@/content/i18n";
import Emph from "../Emph";
import StorePhoto from "../StorePhoto";
import { openDokuCheckout } from "./dokuCheckout";
import QrisCode from "./QrisCode";
import MethodMark from "./MethodMark";
import MessagePreview from "./MessagePreview";
import { cancelBooking, changePaymentMethod, checkPayment } from "@/lib/booking/api";
import { useBooking, useNow, useRooms, useSettings } from "@/lib/booking/hooks";
import { GUEST_GROUPS, METHODS, isCheckoutLink, methodInfo } from "@/lib/booking/payments";
import { fmtDate, fmtDateTime, formatPhone, idr } from "@/lib/booking/format";
import type { Booking, BookingStatus, PaymentMethodId } from "@/lib/booking/types";

/**
 * One page per booking, and the page every message links to.
 *
 * It is the whole after-sales journey in one place, and a three step tracker
 * at the top says where the booking is: made, paid, confirmed.
 *
 *   pending    approved: the guest picks how to pay, then pays, while the
 *              hold is running
 *   paid       WAITING: the money is in, and someone at the property is
 *              reviewing the booking. The page says so, says the room is
 *              still held, and says the answer comes by email.
 *   confirmed  the stay is on: calendar file, directions
 *   rejected   why, and that the payment is refunded
 *   expired / cancelled
 *
 * The guest can come back to it any time from the link in their email; no
 * account is involved.
 */
export default function OrderView({ locale, code }: { locale: Locale; code: string }) {
  const t = getDict(locale);
  const o = t.order;
  const booking = useBooking(code);
  const now = useNow(1000);

  if (booking === undefined) {
    return (
      <div className="sv-order-loading" role="status">
        <LoaderCircle className="sv-spin" size={20} strokeWidth={1.6} aria-hidden="true" />
        {o.loading}
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="sv-order-empty">
        <h1 className="sv-statement">{o.notFoundTitle}</h1>
        <p className="sv-lead">{o.notFoundLead}</p>
        <div className="sv-actions">
          <Link href={localePath(locale, "booking/check")} className="sv-btn sv-btn--primary">
            <span>{o.checkGo}</span>
          </Link>
          <Link href={localePath(locale, "booking")} className="sv-btn sv-btn--ghost">
            <span>{t.common.bookNow}</span>
          </Link>
        </div>
      </div>
    );
  }

  const status: BookingStatus =
    (booking.status === "pending" || booking.status === "requested") && now && Date.parse(booking.payment.expiresAt) <= now ? "expired" : booking.status;

  return <Order booking={booking} status={status} locale={locale} now={now} />;
}

function Order({ booking, status, locale, now }: { booking: Booking; status: BookingStatus; locale: Locale; now: number }) {
  const t = getDict(locale);
  const o = t.order;
  const c = t.checkout;
  const settings = useSettings();
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "check" | "cancel" | "method" | "paid" | "expire" | "accept" | "reject">(null);
  const rooms = useRooms();
  const [notYet, setNotYet] = useState(false);
  const [changing, setChanging] = useState(false);
  const [methodFailed, setMethodFailed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  /* Null until the guest picks one here, after the admin accepts. */
  const method = booking.payment.method ? methodInfo(booking.payment.method) : null;
  /* No charge open yet (or DOKU refused it): the page asks how to pay first. */
  const needsMethod = status === "pending" && !booking.payment.reference;
  const checkoutUrl =
    status === "pending" && isCheckoutLink(booking.payment.reference) ? booking.payment.reference : null;

  /* E-wallets leave the pop-up for a new tab: DOKU hands over to the wallet's
     own page (DANA), which refuses to be framed, so the pop-up hung loading. */
  const inPopup = checkoutUrl !== null && method?.group !== "ewallet";

  /* A VA, QRIS or card opened through DOKU Checkout pops DOKU's page up as soon as the order
     page opens, once per charge in this tab: a reload or a return from DOKU
     does not open it again; the Bayar button does. */
  useEffect(() => {
    if (!checkoutUrl || !inPopup) return;
    const key = `sv-checkout-shown:${checkoutUrl}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* Storage blocked: opening every time is the safer side. */
    }
    void openDokuCheckout(checkoutUrl);
  }, [checkoutUrl, inPopup]);

  const firstName = booking.guest.name.split(" ")[0];
  const requested = status === "requested";
  /* Old flow: paid first, then waiting for the admin. */
  const waiting = status === "paid";
  const accepted = status === "confirmed" || status === "checked_in" || status === "completed";
  const rejected = status === "rejected";
  /* Tracker (made, approval, payment): which steps are done, and which one is live. */
  const approved = status === "pending" || waiting || accepted;
  const track: ("done" | "now" | "todo" | "fail")[] = [
    "done",
    approved ? "done" : requested ? "now" : "fail",
    accepted || waiting ? "done" : status === "pending" ? "now" : approved ? "fail" : "todo",
  ];

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied((k) => (k === key ? null : k)), 1800);
    } catch {
      /* Clipboard refused: the number is still on screen to select by hand. */
    }
  };

  const run = async (kind: NonNullable<typeof busy>, task: () => Promise<unknown>) => {
    setBusy(kind);
    await task();
    setBusy(null);
  };

  const onCheck = () =>
    run("check", async () => {
      const b = await checkPayment(booking.code);
      setNotYet(!!b && b.status === "pending");
    });

  const onPick = (id: PaymentMethodId) =>
    run("method", async () => {
      setMethodFailed(false);
      const b = await changePaymentMethod(booking.code, id).catch(() => null);
      setMethodFailed(!b);
      if (b) setChanging(false);
      setNotYet(false);
    });

  const methodPicker = (
    <>
      <div className="sv-pay sv-pay--compact" role="radiogroup" aria-label={needsMethod ? c.payTitle : o.changeMethod} aria-busy={busy === "method"}>
        {GUEST_GROUPS.map((group) => {
          const options = METHODS.filter((m) => m.group === group && settings.methods[m.id]);
          if (!options.length) return null;
          return (
            <fieldset key={group} className="sv-pay-group">
              <legend>
                <span>{c.groups[group as keyof typeof c.groups]}</span>
                {needsMethod ? <small>{c.groupHints[group as keyof typeof c.groupHints]}</small> : null}
              </legend>
              <div className="sv-pay-opts">
                {options.map((m) => {
                  /* Without an open charge nothing is chosen, so a method that failed can be tapped again. */
                  const checked = !needsMethod && method?.id === m.id;
                  return (
                    <label key={m.id} className="sv-pay-opt" data-checked={checked ? "true" : undefined}>
                      <input type="radio" name="method-change" className="sr-only" checked={checked} disabled={!!busy} onChange={() => onPick(m.id)} />
                      <span className="sv-pay-radio" aria-hidden="true" />
                      <MethodMark method={m} label={m.id === "card" ? c.groups.card : m.label} />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>
      {busy === "method" || methodFailed ? (
        <p className="sv-bk-nudge" role="status">
          {busy === "method" ? o.openingCharge : o.methodFailed}
        </p>
      ) : null}
    </>
  );

  /* `now` is 0 until the clock has ticked once in the browser: show the full
     window rather than a guess. */
  const left = now ? Math.max(0, Date.parse(booking.payment.expiresAt) - now) : Date.parse(booking.payment.expiresAt) - Date.parse(booking.createdAt);
  const clock = formatLeft(left);

  const title =
    status === "pending"
      ? o.pendingTitle
      : requested
        ? o.requestTitle
        : waiting
        ? o.waitTitle
        : status === "confirmed"
          ? o.confirmedTitle
          : status === "checked_in"
            ? o.stayingTitle
            : status === "completed"
              ? o.completedTitle
              : rejected
                ? o.rejectedTitle
                : status === "expired"
                  ? o.expiredTitle
                  : o.cancelledTitle;

  const lead =
    status === "pending"
      ? needsMethod
        ? o.pickLead
        : o.pendingLead
      : requested
        ? fill(o.requestLead, { name: firstName, email: booking.guest.email })
        : waiting
        ? fill(o.waitLead, { name: firstName, email: booking.guest.email })
        : accepted
          ? fill(o.paidLead, { name: firstName, total: idr(booking.payment.amount) })
          : rejected
            ? fill(o.rejectedLead, { name: firstName })
            : status === "expired"
              ? o.expiredLead
              : o.cancelledLead;

  const again = `${localePath(locale, "booking")}?unit=${booking.units[0]}&guests=${booking.guests}`;

  return (
    <div className="sv-order" data-status={status}>
      {/* --- Head ------------------------------------------------------- */}
      <header className="sv-order-head">
        <div className="sv-order-code">
          <span className="sv-label">{o.code}</span>
          <button type="button" className="sv-copy tnum" onClick={() => copy(booking.code, "code")}>
            {booking.code}
            {copied === "code" ? <Check size={14} strokeWidth={2} aria-hidden="true" /> : <Copy size={14} strokeWidth={1.6} aria-hidden="true" />}
            <span className="sr-only">{copied === "code" ? o.copied : o.copy}</span>
          </button>
        </div>
        <span className="sv-pill" data-status={status}>
          {o.status[status]}
        </span>
      </header>

      <ol className="sv-track" aria-label={o.status[status]}>
        {o.track.map((label, i) => (
          <li key={label} data-state={track[i]} aria-current={track[i] === "now" ? "step" : undefined}>
            <span className="sv-track-dot" aria-hidden="true">
              {track[i] === "done" ? <Check size={13} strokeWidth={2.4} /> : i + 1}
            </span>
            <span>{label}</span>
          </li>
        ))}
      </ol>

      {accepted ? (
        <span className="sv-order-tick" aria-hidden="true">
          <svg viewBox="0 0 52 52">
            <path d="M14 27 L23 36 L39 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter" />
          </svg>
        </span>
      ) : null}
      {waiting || requested ? (
        <span className="sv-order-tick sv-order-tick--wait" aria-hidden="true">
          <Hourglass size={24} strokeWidth={1.5} />
        </span>
      ) : null}

      <h1 className="sv-statement sv-order-title">
        <Emph text={title} />
      </h1>
      <p className="sv-lead sv-order-lead">{lead}</p>

      <div className="sv-order-grid">
        <div className="sv-order-main">
          {/* --- Pending: how to pay ------------------------------------- */}
          {status === "pending" ? (
            <section className="sv-pay-card">
              <div className="sv-pay-card-top">
                <div>
                  <span className="sv-label">{o.timeLeft}</span>
                  <p className="sv-countdown tnum" aria-live="off">
                    <Clock size={18} strokeWidth={1.6} aria-hidden="true" />
                    {clock}
                  </p>
                  <p className="sv-pay-card-due">{fill(o.payBefore, { time: fmtDateTime(booking.payment.expiresAt, locale) })}</p>
                </div>
                <div className="sv-pay-card-amount">
                  <span className="sv-label">{o.amount}</span>
                  <button type="button" className="sv-copy sv-copy--big tnum" onClick={() => copy(String(booking.payment.amount), "amount")}>
                    {idr(booking.payment.amount)}
                    {copied === "amount" ? <Check size={14} strokeWidth={2} aria-hidden="true" /> : <Copy size={14} strokeWidth={1.6} aria-hidden="true" />}
                    <span className="sr-only">{copied === "amount" ? o.copied : o.copy}</span>
                  </button>
                </div>
              </div>

              {needsMethod || !method ? (
                <>
                  <div className="sv-pay-card-body">
                    <p className="sv-pay-card-title">{c.payTitle}</p>
                    <p className="sv-pay-note">{c.payLead}</p>
                  </div>
                  {methodPicker}
                </>
              ) : (
                <>
                  <div className="sv-pay-card-body">
                    <MethodMark method={method} label={method.id === "card" ? c.groups.card : method.label} />
                    {method.group === "va" && checkoutUrl ? (
                      /* Opened through DOKU Checkout: the number lives on DOKU's page. */
                      <>
                        <p className="sv-pay-card-title">{fill(o.vaCheckoutTitle, { bank: method.bank ?? "" })}</p>
                        {/* Opens as DOKU's pop-up over this page; the link is the fallback without script. */}
                        <a
                          className="sv-btn sv-btn--primary"
                          href={booking.payment.reference}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.preventDefault();
                            void openDokuCheckout(booking.payment.reference);
                          }}
                        >
                          <span>{o.vaCheckoutGo}</span>
                        </a>
                        <ol className="sv-pay-steps">
                          {o.vaCheckoutSteps.map((s) => (
                            <li key={s}>{fill(s, { bank: method.bank ?? "" })}</li>
                          ))}
                        </ol>
                      </>
                    ) : method.group === "va" ? (
                      <>
                        <p className="sv-pay-card-title">{fill(o.vaTitle, { bank: method.bank ?? "" })}</p>
                        <button type="button" className="sv-copy sv-copy--va tnum" onClick={() => copy(booking.payment.reference, "ref")}>
                          {booking.payment.reference.replace(/(\d{4})(?=\d)/g, "$1 ")}
                          {copied === "ref" ? <Check size={16} strokeWidth={2} aria-hidden="true" /> : <Copy size={16} strokeWidth={1.6} aria-hidden="true" />}
                          <span className="sr-only">{copied === "ref" ? o.copied : o.copy}</span>
                        </button>
                        <ol className="sv-pay-steps">
                          {o.vaSteps.map((s) => (
                            <li key={s}>{fill(s, { bank: method.bank ?? "" })}</li>
                          ))}
                        </ol>
                      </>
                    ) : method.group === "qris" && checkoutUrl ? (
                      /* Opened through DOKU Checkout: the code shows in DOKU's pop-up. */
                      <>
                        <p className="sv-pay-card-title">{o.qrisTitle}</p>
                        <a
                          className="sv-btn sv-btn--primary"
                          href={checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.preventDefault();
                            void openDokuCheckout(checkoutUrl);
                          }}
                        >
                          <span>{o.vaCheckoutGo}</span>
                        </a>
                        <ol className="sv-pay-steps">
                          {o.qrisCheckoutSteps.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ol>
                      </>
                    ) : method.group === "qris" ? (
                      <>
                        <p className="sv-pay-card-title">{o.qrisTitle}</p>
                        <QrisCode value={booking.payment.reference} label={o.qrisTitle} />
                        <ol className="sv-pay-steps">
                          {o.qrisSteps.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ol>
                      </>
                    ) : method.group === "ewallet" ? (
                      <>
                        <p className="sv-pay-card-title">{fill(o.ewalletTitle, { wallet: method.label })}</p>
                        {/* Checkout or not, a new tab: the wallet's own page cannot be framed. */}
                        <a className="sv-btn sv-btn--primary" href={booking.payment.reference} target="_blank" rel="noopener noreferrer">
                          <span>{fill(o.ewalletOpen, { wallet: method.label })}</span>
                          <ArrowUpRight size={16} strokeWidth={1.6} aria-hidden="true" />
                        </a>
                        <ol className="sv-pay-steps">
                          {o.ewalletSteps.map((s) => (
                            <li key={s}>{fill(s, { wallet: method.label })}</li>
                          ))}
                        </ol>
                      </>
                    ) : (
                      <>
                        <p className="sv-pay-card-title">{o.cardTitle}</p>
                        {/* Through DOKU Checkout: DOKU's pop-up; the Payment Page opens a new tab. */}
                        <a
                          className="sv-btn sv-btn--primary"
                          href={booking.payment.reference}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={
                            checkoutUrl
                              ? (e) => {
                                  e.preventDefault();
                                  void openDokuCheckout(checkoutUrl);
                                }
                              : undefined
                          }
                        >
                          {checkoutUrl ? null : <CreditCard size={16} strokeWidth={1.6} aria-hidden="true" />}
                          <span>{checkoutUrl ? o.vaCheckoutGo : o.cardGo}</span>
                        </a>
                        <p className="sv-pay-note">{o.cardNote}</p>
                      </>
                    )}
                  </div>

                  <div className="sv-pay-card-actions">
                    <button type="button" className="sv-btn sv-btn--primary" onClick={onCheck} disabled={!!busy} aria-busy={busy === "check"}>
                      {busy === "check" ? <LoaderCircle className="sv-spin" size={16} strokeWidth={1.8} aria-hidden="true" /> : <Check size={16} strokeWidth={1.8} aria-hidden="true" />}
                      <span>{busy === "check" ? o.checking : o.paidCheck}</span>
                    </button>
                    <button type="button" className="sv-textlink" onClick={() => setChanging((v) => !v)} aria-expanded={changing}>
                      {changing ? o.keepMethod : o.changeMethod}
                    </button>
                  </div>
                  {notYet ? (
                    <p className="sv-bk-nudge" role="status">
                      {o.notYet}
                    </p>
                  ) : null}

                  {changing ? methodPicker : null}
                </>
              )}
            </section>
          ) : null}

          {/* --- Requested: being reviewed, nothing to pay yet ------------ */}
          {requested ? (
            <section className="sv-sent sv-sent--wait">
              <p className="sv-wait-note">
                <Clock size={18} strokeWidth={1.5} aria-hidden="true" />
                {o.requestNote}
              </p>
              <details className="sv-sent-preview">
                <summary>{o.viewMessages}</summary>
                <MessagePreview booking={booking} template="requested" settings={settings} locale={locale} />
              </details>
            </section>
          ) : null}

          {/* --- Waiting (old flow): paid, being reviewed ----------------- */}
          {waiting ? (
            <section className="sv-sent sv-sent--wait">
              <p className="sv-wait-note">
                <Clock size={18} strokeWidth={1.5} aria-hidden="true" />
                {o.waitNote}
              </p>
              <p className="sv-label">{o.receiptSentTo}</p>
              <ul>
                <li>
                  <Mail size={15} strokeWidth={1.7} aria-hidden="true" />
                  {booking.guest.email}
                </li>
              </ul>
              <details className="sv-sent-preview">
                <summary>{o.viewMessages}</summary>
                <MessagePreview booking={booking} template="payment_received" settings={settings} locale={locale} />
              </details>
            </section>
          ) : null}

          {/* --- Confirmed: where the confirmation went ------------------- */}
          {accepted ? (
            <section className="sv-sent">
              <p className="sv-label">{o.sentTo}</p>
              <ul>
                <li>
                  <Check size={15} strokeWidth={2} aria-hidden="true" />
                  {booking.guest.email}
                </li>
              </ul>
              <details className="sv-sent-preview">
                <summary>{o.viewMessages}</summary>
                <MessagePreview booking={booking} template="confirmed" settings={settings} locale={locale} />
              </details>
              <div className="sv-actions">
                <button type="button" className="sv-btn sv-btn--primary" onClick={() => downloadIcs(booking, rooms.filter((r) => booking.units.includes(r.unit)).map((r) => r.name).join(", "))}>
                  <CalendarPlus size={16} strokeWidth={1.6} aria-hidden="true" />
                  <span>{o.addCalendar}</span>
                </button>
                {booking.payment.status === "paid" ? (
                  /* The token lives in this browser, so the address is made on the tap, not while rendering. */
                  <button type="button" className="sv-btn sv-btn--ghost" onClick={() => downloadInvoice(booking.code)}>
                    <FileDown size={16} strokeWidth={1.6} aria-hidden="true" />
                    <span>{o.invoice}</span>
                  </button>
                ) : null}
                <a className="sv-btn sv-btn--ghost" href={place.mapHref} target="_blank" rel="noopener noreferrer">
                  <MapPin size={16} strokeWidth={1.6} aria-hidden="true" />
                  <span>{o.directions}</span>
                </a>
              </div>
            </section>
          ) : null}

          {/* --- Rejected: why, and the refund ---------------------------- */}
          {rejected ? (
            <section className="sv-sent sv-sent--rejected">
              {booking.rejectReason ? (
                <>
                  <p className="sv-label">{o.reason}</p>
                  <p className="sv-reject-reason">{booking.rejectReason}</p>
                </>
              ) : null}
              {booking.payment.status === "paid" ? <p className="sv-refund">{fill(o.refund, { total: idr(booking.payment.amount) })}</p> : null}
              <div className="sv-actions">
                <Link href={again} className="sv-btn sv-btn--primary">
                  <RotateCcw size={16} strokeWidth={1.6} aria-hidden="true" />
                  <span>{o.bookAgain}</span>
                </Link>
                <a className="sv-btn sv-btn--ghost" href={waHref(`${t.common.waHello} (${booking.code})`, settings.contact.whatsapp)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={16} strokeWidth={1.6} aria-hidden="true" />
                  <span>{o.contact}</span>
                </a>
              </div>
            </section>
          ) : null}

          {status === "expired" || status === "cancelled" ? (
            <div className="sv-actions">
              <Link href={again} className="sv-btn sv-btn--primary">
                <RotateCcw size={16} strokeWidth={1.6} aria-hidden="true" />
                <span>{o.bookAgain}</span>
              </Link>
            </div>
          ) : null}

        </div>

        {/* --- Details ------------------------------------------------------ */}
        <aside className="sv-order-details" aria-label={o.details}>
          <p className="sv-label">{o.details}</p>
          <ul className="sv-order-rooms">
            {booking.units.map((id) => {
              const room = rooms.find((x) => x.unit === id);
              if (!room) return null;
              return (
                <li key={id}>
                  <span className="sv-order-thumb">{room.photos[0] ? <StorePhoto src={room.photos[0]} alt="" sizes="64px" /> : null}</span>
                  <span>
                    <strong>{room.name}</strong>
                    <small className="tnum">
                      {room.size} m² · {room.bedrooms} {room.bedrooms === 1 ? t.rooms.bedroomShortOne : t.rooms.bedroomsShort}
                    </small>
                  </span>
                </li>
              );
            })}
          </ul>
          <dl className="sv-order-list">
            <div>
              <dt>{o.stay}</dt>
              <dd>
                {fmtDate(booking.checkIn, locale, "day")} → {fmtDate(booking.checkOut, locale, "day")}
                <small className="tnum">{nightsText(t, booking.quote.nights)}</small>
              </dd>
            </div>
            <div>
              <dt>{o.guests}</dt>
              <dd className="tnum">
                {guestsText(t, booking.guests)}
              </dd>
            </div>
            <div>
              <dt>{o.contactLabel}</dt>
              <dd>
                {booking.guest.name}
                <small>{booking.guest.email}</small>
                <small className="tnum">{formatPhone(booking.guest.phone)}</small>
              </dd>
            </div>
            {method ? (
              <div>
                <dt>{o.method}</dt>
                <dd>
                  <span className="sv-order-method">
                    {/* The name is written next to the logo, so the logo says nothing to screen readers. */}
                    {method.logos.length ? <span aria-hidden="true"><MethodMark method={method} size="sm" label="" /></span> : null}
                    <span>{method.id === "card" ? c.groups.card : method.label}</span>
                  </span>
                  {booking.payment.paidAt ? (
                    <small>
                      {o.paidAt} {fmtDateTime(booking.payment.paidAt, locale)}
                    </small>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </dl>
          <div className="sv-bk-breakdown">
            <ul>
              {booking.quote.lines.map((line) => (
                <li key={line.unit}>
                  <span>
                    {rooms.find((r) => r.unit === line.unit)?.name ?? line.unit}
                    <small className="tnum">{nightsText(t, line.nights.length)}</small>
                  </span>
                  <span className="tnum">{idr(line.subtotal)}</span>
                </li>
              ))}
              {booking.quote.discount ? (
                <>
                  <li className="sv-bk-sub">
                    <span>{c.subtotal}</span>
                    <span className="tnum">{idr(booking.quote.subtotal ?? booking.quote.total)}</span>
                  </li>
                  <li className="sv-bk-discount">
                    <span>{fill(c.promoOff, { code: booking.quote.promo?.code ?? "" })}</span>
                    <span className="tnum">−{idr(booking.quote.discount)}</span>
                  </li>
                </>
              ) : null}
            </ul>
            <p className="sv-bk-total">
              <span>
                {c.total}
                <small>{c.taxIncluded}</small>
              </span>
              <strong className="tnum">{idr(booking.quote.total)}</strong>
            </p>
          </div>

          {status === "pending" || requested ? (
            confirmCancel ? (
              <div className="sv-confirm" role="alertdialog" aria-label={o.cancel}>
                <p>{o.cancelConfirm}</p>
                <div>
                  <button
                    type="button"
                    className="sv-btn sv-btn--clay sv-btn--sm"
                    disabled={!!busy}
                    onClick={() => run("cancel", () => cancelBooking(booking.code, "guest"))}
                  >
                    {o.cancelYes}
                  </button>
                  <button type="button" className="sv-btn sv-btn--ghost sv-btn--sm" onClick={() => setConfirmCancel(false)}>
                    {o.keep}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="sv-order-cancel" onClick={() => setConfirmCancel(true)}>
                {o.cancel}
              </button>
            )
          ) : null}

          <a className="sv-order-help" href={waHref(`${t.common.waHello} (${booking.code})`, settings.contact.whatsapp)} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={15} strokeWidth={1.6} aria-hidden="true" />
            {o.contact}
            <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
          </a>
        </aside>
      </div>
    </div>
  );
}

function formatLeft(ms: number) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
}

/** An all-day calendar event for the stay, built in the browser. */
function downloadIcs(b: Booking, rooms: string) {
  const d = (s: string) => s.replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const escape = (s: string) => s.replace(/[,;\\]/g, (m) => `\\${m}`);
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Suka Village//Booking//ID",
    "BEGIN:VEVENT",
    `UID:${b.code}@sukavillage`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${d(b.checkIn)}`,
    `DTEND;VALUE=DATE:${d(b.checkOut)}`,
    `SUMMARY:${escape(`Suka Village · ${b.code}`)}`,
    `LOCATION:${escape(place.address)}`,
    `DESCRIPTION:${escape(`${rooms} · ${b.guests}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `suka-village-${b.code}.ics`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Downloads the paid invoice (a file, not a page: a plain link click, made on the tap because the token lives in this browser). */
function downloadInvoice(code: string) {
  const a = document.createElement("a");
  a.href = `/api/bookings/${encodeURIComponent(code)}/invoice${tokenQuery(code)}`;
  a.download = "";
  a.click();
}
