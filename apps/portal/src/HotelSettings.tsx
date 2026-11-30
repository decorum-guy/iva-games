import { STANDARD_PLAYLIST } from "@iva-games/grand-hotel";
import type { HotelSettings } from "@iva-games/grand-hotel";
import { HotelSettingsFields } from "@iva-games/grand-hotel/settings";
import type { Language } from "./types";

/** Keep the complete hotel programme out of the portal's initial download. */
export default function HotelRoomSettings({ value, onChange, locale }: {
  value: HotelSettings | undefined;
  onChange: (value: HotelSettings) => void;
  locale: Language;
}) {
  const settings = value ?? { mode: "standard", playlist: structuredClone(STANDARD_PLAYLIST), shuffle: false };
  return <HotelSettingsFields value={settings} onChange={onChange} locale={locale} />;
}
