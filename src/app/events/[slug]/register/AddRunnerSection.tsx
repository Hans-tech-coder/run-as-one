"use client";

import React from "react";
import { Plus } from "lucide-react";
import { describePromo, oneRunnerCodeNotice } from "@/lib/discount";
import { ORDER_SIZE_LIMIT_MESSAGE } from "@/lib/order-size";
import FreeSlotOffer from "./FreeSlotOffer";
import GroupLimitNotice from "./GroupLimitNotice";
import type { usePromoPricing } from "./usePromoPricing";

/**
 * What stands under the runner cards on step 1 of both wizards: the group
 * deal's free-slot offer, *Add Another Runner*, and whichever notice says why
 * that button is disabled. Which of them applies is `usePromoPricing`'s. None
 * of it on a couple, which is two runners and no more.
 */
export default function AddRunnerSection({
  runners,
  pricing,
  onAdd,
}: {
  /** Runners on the order right now. */
  runners: number;
  pricing: Pick<
    ReturnType<typeof usePromoPricing>,
    | "coupleOrder"
    | "groupPromo"
    | "groupOffer"
    | "groupLimit"
    | "atGroupLimit"
    | "soloCode"
    | "atSoloLimit"
    | "atOrderLimit"
  >;
  onAdd: (count: number) => void;
}) {
  const { coupleOrder, groupPromo, groupOffer, groupLimit, atGroupLimit, soloCode, atSoloLimit, atOrderLimit } =
    pricing;

  // A couple is exactly two: nothing to offer, add or explain here.
  if (coupleOrder) return null;

  return (
    <>
      {groupOffer && !atSoloLimit && (
        <FreeSlotOffer
          needed={groupOffer.needed}
          free={groupOffer.free}
          onAdd={() => onAdd(groupOffer.needed)}
        />
      )}

      {/* The other end of that offer: the group is whole, the button
          below is disabled, and this is the reason why. */}
      {atGroupLimit && groupPromo && groupLimit !== null && (
        <GroupLimitNotice
          id="group-limit-notice"
          runners={runners}
          limit={groupLimit}
          free={groupPromo.getQuantity ?? 0}
          label={describePromo(groupPromo)}
        />
      )}

      {atSoloLimit && soloCode && (
        <p
          id="solo-limit-notice"
          role="status"
          className="mt-4 m-0 rounded-panel border border-white/10 bg-white/5 p-5 text-sm leading-relaxed text-secondary"
        >
          {oneRunnerCodeNotice(soloCode)}
        </p>
      )}

      {atOrderLimit && (
        <p
          id="order-limit-notice"
          role="status"
          className="mt-4 m-0 rounded-panel border border-white/10 bg-white/5 p-5 text-sm leading-relaxed text-secondary"
        >
          {ORDER_SIZE_LIMIT_MESSAGE}
        </p>
      )}

      <button
        className="w-full mt-4 flex items-center justify-center gap-2 border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/30 text-white font-bold py-4 rounded-control transition-all disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-white/10 disabled:hover:bg-white/5"
        onClick={() => onAdd(1)}
        disabled={atGroupLimit || atSoloLimit || atOrderLimit}
        aria-describedby={
          atGroupLimit
            ? "group-limit-notice"
            : atSoloLimit
              ? "solo-limit-notice"
              : atOrderLimit
                ? "order-limit-notice"
                : undefined
        }
      >
        <Plus size={20} /> Add Another Runner
      </button>
    </>
  );
}
