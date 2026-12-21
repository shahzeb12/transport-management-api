import React, { useState } from "react";
import { BusSeatSelect } from "react-seat-select";

interface BusSeat {
  id: string;
  type: "seater" | "sleeper";
  isBlank: boolean;
}

interface BusColumn {
  id: string;
  seats: BusSeat[];
}

interface BusSection {
  title?: string;
  columns: BusColumn[];
}

const COLUMN_IDS = ["A", "B", "C", "D"];
const AISLE_AFTER_COLUMN = 2;

export function buildBusConfig(capacity: number): BusSection[] {
  const seatCount = Math.max(capacity, 1);
  const rows = Math.ceil(seatCount / COLUMN_IDS.length);

  const seatColumns: BusColumn[] = COLUMN_IDS.map((columnId, columnIndex) => ({
    id: columnId,
    seats: Array.from({ length: rows }, (_, rowIndex) => {
      const number = rowIndex * COLUMN_IDS.length + columnIndex + 1;

      if (number > seatCount) {
        return {
          id: `${columnId}-blank-${rowIndex}`,
          type: "seater" as const,
          isBlank: true,
        };
      }

      return {
        id: String(number),
        type: "seater" as const,
        isBlank: false,
      };
    }),
  }));

  const aisle: BusColumn = {
    id: "AISLE",
    seats: Array.from({ length: rows }, (_, rowIndex) => ({
      id: `aisle-${rowIndex}`,
      type: "seater" as const,
      isBlank: true,
    })),
  };

  const columns = [
    ...seatColumns.slice(0, AISLE_AFTER_COLUMN),
    aisle,
    ...seatColumns.slice(AISLE_AFTER_COLUMN),
  ];

  return [{ title: "Main deck", columns }];
}

const CUSTOM_STYLES = [
  {
    sectionStyle: { fontFamily: "inherit" },
    seatStyles: { borderRadius: 6, fontSize: 11 },
    availableStyles: {
      background: "var(--surface-hover)",
      color: "var(--text)",
    },
    bookedStyles: {
      background: "var(--border)",
      color: "var(--text-muted)",
    },
    selectedStyles: {
      background: "var(--primary)",
      color: "#ffffff",
    },
  },
];

const LEGEND_CONFIG = {
  availableSeatText: "Available",
  bookedSeatText: "Booked",
  selectedSeatText: "Selected",
};

interface Props {
  capacity: number;
  bookedCount?: number;
  interactive?: boolean;
  maxSelectable?: number;
  onSelectionChange?: (selectedSeatIds: string[]) => void;
  note?: string;
}

export function BusSeatMap({
  capacity,
  bookedCount = 0,
  interactive = false,
  maxSelectable = 10,
  onSelectionChange,
  note,
}: Props) {
  const [selected, setSelected] = useState<string[]>([]);

  const config = buildBusConfig(capacity);
  const bookedSeats = Array.from(
    { length: Math.min(bookedCount, capacity) },
    (_, index) => String(index + 1)
  );

  const handleSelect = (seat: BusSeat) => {
    if (!interactive) return;

    setSelected((previous) => {
      const next = [...previous, seat.id];
      onSelectionChange?.(next);
      return next;
    });
  };

  const handleUnselect = (seat: BusSeat) => {
    if (!interactive) return;

    setSelected((previous) => {
      const next = previous.filter((id) => id !== seat.id);
      onSelectionChange?.(next);
      return next;
    });
  };

  return (
    <div>
      <BusSeatSelect
        config={config}
        bookedSeats={bookedSeats}
        onSelect={handleSelect}
        onUnselect={handleUnselect}
        maxSelectedSeats={interactive ? maxSelectable : 0}
        customStyles={CUSTOM_STYLES}
        showBookedSeatLabel
        showSelectedSeatLabel
        showDefaultLegend
        legendConfig={LEGEND_CONFIG}
      />
      <p
        style={{
          fontSize: 12,
          color: "var(--text-muted)",
          marginTop: 8,
        }}
      >
        {interactive
          ? `${selected.length} seat(s) selected · ${capacity - bookedSeats.length} available`
          : note ??
            `${bookedSeats.length}/${capacity} seats occupied (approximate from booking counts)`}
      </p>
    </div>
  );
}
