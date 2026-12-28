import {ScanForm} from '../Scan';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  getOwnerContracts,
  createK23Contract,
} from '../../../demo/ownerApi';
import {
  Scope,
  Form,
  Pending,
  Row,
  date,
  today,
  money,
  label,
  Fields,
} from './Shared';
export function Contracts({
  owner,
  rooms,
  drafts,
  setDrafts,
}: Scope & {
  drafts: Record<string, Fields>;
  setDrafts: React.Dispatch<React.SetStateAction<Record<string, Fields>>>;
}) {
  const q = useQuery({
    queryKey: ['k23_contracts', owner],
    queryFn: () => getOwnerContracts(owner),
  });
  const [id, pick] = useState(''),
    [filter, setFilter] = useState('');
  if (!q.isSuccess) return <Pending q={q} />;
  const rows = rooms
    .map((room) => {
      const contract = q.data.find(
        (c) =>
          c.room_id === room.id &&
          ['active', 'expiring_soon'].includes(c.status),
      );
      return {
        room,
        contract,
        status: contract
          ? contract.status === 'active'
            ? 'Còn hạn'
            : 'Sắp hết hạn'
          : drafts[room.id]
            ? 'Bản nháp'
            : 'Chưa có hợp đồng',
      };
    })
    .filter((r) => !filter || r.status === filter);
  const row = rows.find((r) => r.room.id === id) || rows[0];
  const draft = drafts[row?.room.id];
  return (
    <>
      <article>
        <h2>Hợp đồng theo phòng</h2>
        <select
          aria-label="Trạng thái hợp đồng"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {['Còn hạn', 'Sắp hết hạn', 'Bản nháp', 'Chưa có hợp đồng'].map(
            (s) => (
              <option key={s}>{s}</option>
            ),
          )}
        </select>
        {!rows.length && <p>Chưa có phòng phù hợp.</p>}
        {rows.map((r) => (
          <Row
            key={r.room.id}
            title={label(r.room)}
            detail={
              r.contract
                ? (r.contract.tenant?.full_name || 'Khách thuê') +
                  ' · Đến ' +
                  date(r.contract.end_date)
                : drafts[r.room.id]?.tenant_name
            }
            tag={r.status}
            active={r === row}
            onClick={() => pick(r.room.id)}
          />
        ))}
        <Link to="/chu-tro/hop-dong">Sổ khách và lịch sử hợp đồng</Link>
      </article>
      {row && (
        <aside key={row.room.id}>
          <h2>{label(row.room)}</h2>
          {row.contract ? (
            <>
              <p>{row.contract.tenant?.full_name}</p>
              <p>{money(row.contract.rent_amount)}/tháng</p>
              <Link to={'/chu-tro/hop-dong/chi-tiet/' + row.contract.id}>
                Xem hợp đồng
              </Link>
            </>
          ) : (
            <Form
              action="Tạo hợp đồng"
              refresh={['k23_contracts', 'k23_tenants', 'operations-rooms']}
              done={() => {
                setFilter('');
                pick(row.room.id);
                setDrafts((prev) => {
                  const next = { ...prev };
                  delete next[row.room.id];
                  return next;
                });
              }}
              save={async (v) => {
                if (!v.tenant_name.trim() || v.end_date <= v.start_date)
                  throw new Error(
                    'Kiểm tra tên và ngày kết thúc phải sau ngày bắt đầu.',
                  );
                const result = await createK23Contract({
                  room_id: row.room.id,
                  owner_id: owner,
                  tenant_name: v.tenant_name.trim(),
                  tenant_phone: v.tenant_phone,tenant_id_card:v.tenant_id_card||undefined,tenant_birth_date:v.tenant_birth_date||undefined,tenant_hometown:v.tenant_hometown||undefined,
                  start_date: v.start_date,
                  end_date: v.end_date,
                  rent_amount: +v.rent_amount,
                  deposit_amount: +v.deposit_amount,
                });
                if (!result.success) throw new Error(result.error);
              }}
            >
              <ScanForm kind="card"/>
              <label>
                Khách thuê
                <input
                  required
                  name="tenant_name"
                  defaultValue={draft?.tenant_name}
                />
              </label>
              <label>
                Điện thoại
                <input
                  required
                  type="tel"
                  pattern="0[0-9]{9}"
                  name="tenant_phone"
                  defaultValue={draft?.tenant_phone}
                />
              </label>
              <label>
                Ngày bắt đầu
                <input
                  required
                  type="date"
                  name="start_date"
                  defaultValue={draft?.start_date ?? today()}
                />
              </label>
              <label>
                Ngày kết thúc
                <input
                  required
                  type="date"
                  name="end_date"
                  defaultValue={draft?.end_date}
                />
              </label>
              <label>
                Giá thuê mỗi tháng (đ)
                <input
                  required
                  type="number"
                  min="0"
                  name="rent_amount"
                  defaultValue={draft?.rent_amount ?? row.room.price}
                />
              </label>
              <label>
                Tiền cọc (đ)
                <input
                  required
                  type="number"
                  min="0"
                  name="deposit_amount"
                  defaultValue={draft?.deposit_amount ?? 0}
                />
              </label>
              <button
                type="button"
                onClick={(e) => {
                  const data = Object.fromEntries(
                    new FormData(e.currentTarget.form!),
                  ) as Fields;
                  setDrafts((prev) => ({ ...prev, [row.room.id]: data }));
                  setFilter('');
                  pick(row.room.id);
                }}
              >
                Lưu bản nháp
              </button>
              <small>
                {draft ? 'Đã lưu nháp. ' : ''}Nháp chỉ giữ khi đang mở trang Vận
                hành. Tạo hợp đồng sẽ kích hoạt ngay.
              </small>
            </Form>
          )}
        </aside>
      )}
    </>
  );
}
