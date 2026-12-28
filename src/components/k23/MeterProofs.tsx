import {
  useBuildingServices,
  useMeterReadings,
} from "../../hooks/queries/useK23";
import type { Invoice } from "../../types/k23";
import { Proof } from "./Scan";
export function MeterProofs({ invoice }: { invoice: Invoice }) {
  const { data: rows = [], isError } = useMeterReadings({
    roomId: invoice.room_id,
    month: invoice.billing_month,
    year: invoice.billing_year,
  });
  const { data: services = [] } = useBuildingServices(
    invoice.room?.building_id,
  );
  if (isError) return <p role="alert">Không tải được ảnh đối chứng.</p>;
  return (
    <>
      {rows.map((r) => {
        const icon = services.find((s) => s.id === r.building_service_id)
          ?.service?.icon;
        return (
          <Proof
            key={r.id}
            src={r.photo_url}
            label={
              "Ảnh công tơ " +
              (icon === "zap" ? "điện" : icon === "droplets" ? "nước" : "") +
              " · " +
              r.previous_reading +
              " → " +
              r.current_reading
            }
          />
        );
      })}
    </>
  );
}
