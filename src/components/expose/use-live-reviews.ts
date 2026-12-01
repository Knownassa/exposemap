import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";

import { getLiveReviewQueryFn } from "@/api/places";

export function useLiveReviews(placeId: string) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    let dispose: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fetchQuery = () => getLiveReviewQueryFn({ data: placeId });

    function stop() {
      stopped = true;
      clearTimeout(timer);
      dispose?.();
    }

    async function subscribe() {
      const live = await fetchQuery();
      if (!live || stopped) return;
      const { createRealtimeClient } = await import("@neon/realtime/client");
      if (stopped) return;

      const client = createRealtimeClient({ url: live.url });
      const subscription = client.subscribe(live.query, { materialize: false });
      dispose = () => client.close();
      subscription.onUpdate(() => {
        void router.invalidate().catch(() => undefined);
      });
      subscription.onStateChange(({ status }) => {
        if (status === "error") stop();
      });

      function schedule(expiresAt: number) {
        timer = setTimeout(() => void renew(), Math.max(0, expiresAt - Date.now() - 10_000));
      }

      async function renew() {
        try {
          const fresh = await fetchQuery();
          if (!fresh || stopped) return;
          await subscription.renew(fresh.query);
          if (!stopped) schedule(fresh.query.expiresAt);
        } catch {
          stop();
        }
      }

      schedule(live.query.expiresAt);
    }

    void subscribe().catch(stop);
    return stop;
  }, [placeId, router]);
}
