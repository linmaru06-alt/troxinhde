import {Scan,Proof} from '../Scan';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getBuildingServices } from '../../../demo/ownerApi';
import {
  getMeterReadings,
  getPreviousMeterReadings,
  batchSaveMeterReadings,
} from '../../../demo/ownerApi';
import { Scope, Form, Pending, Row, label } from './Shared';
export function Meters({ building, period, rooms, owner }: Scope) {
  const [year, month] = period.split('-').map(Number);
  const params = { buildingId: building, year, month };
  const [id, pick] = useState(rooms[0].id);
  const q = useQuery({
    queryKey: ['operations-meter', owner, params],
    queryFn: () =>
      Promise.all([
        getBuildingServices(building),
        getMeterReadings(params),
        getPreviousMeterReadings(params),
      ]),
  });
  if (!q.isSuccess) return <Pending q={q} />;
  const [services, current, prev] = q.data;
  const meters = ['zap', 'droplets'].map((icon) =>
    services.find(
      (s) =>
        s.is_active !== false &&
        s.service?.charge_type === 'per_unit' &&
        s.service.icon === icon,
    ),
  );
  if (!meters[0] || !meters[1])
    return (
      <article>
        Hãy bật dịch vụ điện và nước theo chỉ số cho tòa nhà này.{' '}
        <Link to="/chu-tro/dich-vu">Cài đặt dịch vụ</Link>
      </article>
    );
  const rows = rooms.map((r) => ({
    ...r,
    units: meters.map((s) => {
      const match = (x: (typeof current)[number]) =>
        x.room_id === r.id && x.building_service_id === s!.id;
      const saved = current.find(match);
      return {
        service: s!.id,
        old: saved?.previous_reading ?? prev.find(match)?.current_reading,
        now: saved?.current_reading,
        photo: saved?.photo_url,
      };
    }),
  }));
  const complete = (r: (typeof rows)[number]) =>
    r.units.every((u) => u.now != null);
  const room = rows.find((r) => r.id === id) || rows[0];
  return (
    <>
      <article>
        <h2>
          Đã chốt {rows.filter(complete).length}/{rows.length} phòng
        </h2>
        <progress value={rows.filter(complete).length} max={rows.length} />
        {rows.map((r) => (
          <Row
            key={r.id}
            title={label(r)}
            detail={`Kỳ trước · ${r.units[0].old ?? '—'} kWh · ${r.units[1].old ?? '—'} m³`}
            tag={complete(r) ? 'Đã chốt' : 'Chưa chốt'}
            active={r === room}
            onClick={() => pick(r.id)}
          />
        ))}
        <Link to="/chu-tro/chot-so">Chốt hàng loạt và lập hóa đơn</Link>
      </article>
      <aside key={JSON.stringify(room)}>
        <h2>{label(room)}</h2>
        <Form
          action="Lưu chỉ số"
          refresh={[
            'operations-meter',
            'k23_meter_readings',
            'k23_meter_readings_prev',
          ]}
          save={(v) =>
            batchSaveMeterReadings(
              room.units.map((u, i) => {
                const old = Number(v['old' + i]),
                  now = Number(v['new' + i]);
                if (now < old)
                  throw new Error('Chỉ số mới không thể nhỏ hơn kỳ trước.');
                return {
                  room_id: room.id,
                  owner_id: owner,
                  building_service_id: u.service,
                  billing_month: month,
                  billing_year: year,
                  previous_reading: old,
                  current_reading: now,
                  photo_url: v["photo"+i] || undefined,
                };
              }),
            )
          }
        >
          {room.units.map((u, i) => (
            <Reading key={i} {...u} i={i} />
          ))}
        </Form>
      </aside>
    </>
  );
}
function Reading({ old, now, i,photo }: {photo?:string; old?: number; now?: number; i: number }) {
  const [a, A] = useState(String(old ?? '')),
    [b, B] = useState(String(now ?? ''));
  const [img,setImg]=useState(photo);
  const unit = i ? 'm³' : 'kWh';
  return (
    <div>
      <b>
        {i ? 'Nước' : 'Điện'} ({unit})
      </b>
      <div className="grid grid-cols-2 gap-2">
        <label>
          Kỳ trước
          <input
            required
            type="number"
            step="0.01"
            min="0"
            readOnly={old != null}
            name={'old' + i}
            value={a}
            onChange={(e) => A(e.target.value)}
          />
        </label>
        <label>
          Kỳ này
          <input
            required
            type="number"
            step="0.01"
            min={a || 0}
            name={'new' + i}
            value={b}
            onChange={(e) => {B(e.target.value);setImg(undefined)}}
          />
        </label>
      </div>
      <Scan kind={i?'water':'electricity'} old={Number(a)} apply={(f,p)=>{B(f.reading);setImg(p)}}/>
      <input type="hidden" name={'photo'+i} value={img||''}/><Proof src={img}/>
      <p>
        {a && b
          ? +b < +a
            ? 'Chỉ số mới thấp hơn kỳ trước'
            : 'Tiêu thụ ' + Number((+b - +a).toFixed(2)) + ' ' + unit
          : 'Nhập đủ hai chỉ số'}
      </p>
    </div>
  );
}
