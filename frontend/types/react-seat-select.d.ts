declare module "react-seat-select" {
  import type { ComponentType, CSSProperties } from "react";

  export interface BusSeat {
    id: string;
    type: "seater" | "sleeper";
    isBlank: boolean;
  }

  export interface BusColumn {
    id: string;
    seats: BusSeat[];
  }

  export interface BusSection {
    title?: string;
    columns: BusColumn[];
  }

  export interface BusSeatSelectSectionStyle {
    rowGap?: string;
    columnGap?: string;
    sectionStyle?: CSSProperties;
    headerStyles?: CSSProperties;
    seatStyles?: CSSProperties;
    availableStyles?: CSSProperties;
    availableForMaleStyles?: CSSProperties;
    availableForFemaleStyles?: CSSProperties;
    bookedStyles?: CSSProperties;
    bookedByMaleStyles?: CSSProperties;
    bookedByFemaleStyles?: CSSProperties;
    selectedStyles?: CSSProperties;
    seatPriceStyles?: CSSProperties;
  }

  export interface BusSeatSelectProps {
    config: BusSection[];
    bookedSeats?: string[];
    bookedByFemaleSeats?: string[];
    bookedByMaleSeats?: string[];
    availableForFemaleSeats?: string[];
    availableForMaleSeats?: string[];
    onSelect?: (seat: BusSeat) => void;
    onUnselect?: (seat: BusSeat) => void;
    maxSelectedSeats?: number;
    customSectionWrapperStyle?: CSSProperties;
    SectionHeader?: ComponentType | null;
    customStyles?: BusSeatSelectSectionStyle[];
    showBookedSeatLabel?: boolean;
    showSelectedSeatLabel?: boolean;
    CustomLegendComponent?: ComponentType;
    showDefaultLegend?: boolean;
    seatPriceMap?: Record<string, number>;
    legendConfig?: {
      bookedSeatText?: string;
      bookedByFemaleSeatText?: string;
      bookedByMaleSeatText?: string;
      selectedSeatText?: string;
      availableSeatText?: string;
      availableForMaleSeatText?: string;
      availableForFemaleSeatText?: string;
    };
  }

  export const BusSeatSelect: ComponentType<BusSeatSelectProps>;
  export const BusSeatLayoutDesigner: ComponentType;
  export const TheaterSeatSelect: ComponentType;
  export const TheaterSeatLayoutDesigner: ComponentType;
}
