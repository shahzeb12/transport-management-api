import { redis } from "../../config/redis";

export interface VehicleLocationEvent {
  type: "vehicle:location";
  vehicleId: string;
  registrationNo: string;
  lat: number;
  lng: number;
  at: string;
}

export type FleetEvent = VehicleLocationEvent;

type FleetEventHandler = (event: FleetEvent) => void;

const CHANNEL_PREFIX = "fleet:";

export function fleetChannel(companyId: string): string {
  return `${CHANNEL_PREFIX}${companyId}`;
}

export async function publishFleetEvent(
  companyId: string,
  event: FleetEvent
): Promise<void> {
  if (!redis.isOpen) {
    return;
  }

  await redis.publish(fleetChannel(companyId), JSON.stringify(event));
}

const handlersByChannel = new Map<string, Set<FleetEventHandler>>();
let subscriber: ReturnType<typeof redis.duplicate> | null = null;

async function getSubscriber() {
  if (!subscriber) {
    subscriber = redis.duplicate();
    subscriber.on("error", (error) => {
      console.error("Fleet event subscriber error:", error);
    });
  }

  if (!subscriber.isOpen) {
    await subscriber.connect();
  }

  return subscriber;
}

export async function subscribeFleetEvents(
  companyId: string,
  handler: FleetEventHandler
): Promise<() => Promise<void>> {
  const channel = fleetChannel(companyId);
  const client = await getSubscriber();

  let handlers = handlersByChannel.get(channel);

  if (!handlers) {
    handlers = new Set();
    handlersByChannel.set(channel, handlers);

    await client.subscribe(channel, (message) => {
      const current = handlersByChannel.get(channel);
      if (!current) {
        return;
      }

      let event: FleetEvent;
      try {
        event = JSON.parse(message) as FleetEvent;
      } catch {
        return;
      }

      for (const currentHandler of current) {
        currentHandler(event);
      }
    });
  }

  handlers.add(handler);

  return async () => {
    const current = handlersByChannel.get(channel);
    if (!current) {
      return;
    }

    current.delete(handler);

    if (current.size === 0) {
      handlersByChannel.delete(channel);
      if (subscriber?.isOpen) {
        await subscriber.unsubscribe(channel);
      }
    }
  };
}

export async function closeFleetEvents(): Promise<void> {
  handlersByChannel.clear();

  if (subscriber?.isOpen) {
    await subscriber.quit();
  }

  subscriber = null;
}
