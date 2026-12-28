import {sample,useOwnerData} from '../demo/ownerData';
import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Building2, CheckCircle2 } from 'lucide-react';
import {
  Form,
  Scope,
  Fields,
  Room,
  Pending,
  today,
} from '../components/k23/operations/Shared';
import { DashboardSidebar } from '../components/layout/DashboardSidebar';
import { K23VipGate } from '../components/k23/subscription/K23VipGate';
import { useAppStore } from '../store/useAppStore';
import { resolveUserIdToUuid } from '../lib/demoAliases';
import { supabase } from '../lib/supabase';
import './operations.css';
import { Meters } from '../components/k23/operations/Meters';
import { Contracts } from '../components/k23/operations/Contracts';
import { Expenses } from '../components/k23/operations/Expenses';
import { Issues } from '../components/k23/operations/Issues';
import { Staff } from '../components/k23/operations/Staff';
const tabs = {
  'dien-nuoc': ['Điện nước', 'Chốt điện nước'],
  'hop-dong': ['Hợp đồng', 'Hợp đồng thuê phòng'],
  'chi-phi': ['Chi phí', 'Chi phí vận hành'],
  'su-co': ['Sự cố', 'Xử lý sự cố'],
  'nhan-vien': ['Nhân viên', 'Phân quyền nhân viên'],
};
export default function OwnerOperationsPage() {
  const id = useAppStore((s) => s.currentUser?.id);
  return (
    <K23VipGate featureTitle="Vận hành K23">
      {id && <Workspace key={id} id={id} />}
    </K23VipGate>
  );
}
function Workspace({ id }: { id: string }) {
  const {portfolio} = useOwnerData();
  const [params, set] = useSearchParams();
  const tab =
    (Object.keys(tabs).find(
      (k) => k === params.get('tab'),
    ) as keyof typeof tabs) || 'dien-nuoc';
  const q = useQuery({
    queryKey: ['operations-buildings', id],
    queryFn: async () => {
      const demo=sample();
      if(demo)return {owner:id,list:demo.blocks.map(b=>({...b,label:b.name+' — '+b.address,shortLabel:b.name}))};
      const owner = await resolveUserIdToUuid(id);
      if (!owner) throw new Error('Chưa xác định được hồ sơ chủ trọ.');
      const { data: list, error } = await supabase
        .from('buildings')
        .select('id,name,address')
        .eq('owner_id', owner)
        .order('name');
      if (error) throw error;
      return {
        owner,
        list: (list ?? []).map((building) => {
          const duplicate = list?.some(
            (other) => other.id !== building.id && other.name === building.name,
          );
          const code = duplicate ? ' · #' + building.id.slice(-8) : '';
          return {
            ...building,
            label: [building.name + code, building.address]
              .filter(Boolean)
              .join(' — '),
            shortLabel: building.name + code,
          };
        }),
      };
    },
  });
  const b =
    q.data?.list.find((x) => x.id === params.get('toa')) ?? q.data?.list[0];
  const [period, setPeriod] = useState(today().slice(0, 7));
  const [drafts, setDrafts] = useState<Record<string, Fields>>({});
  const rooms = useQuery({
    queryKey: ['operations-rooms', q.data?.owner],
    enabled: !!b && ['dien-nuoc', 'hop-dong', 'su-co'].includes(tab),
    queryFn: async () => {
      const demo=sample();
      if(demo)return demo.rooms.map(r=>({id:r.id,title:r.title,room_number:r.roomNumber,price:r.price,building_id:r.buildingId}));
      const { data, error } = await supabase
        .from('rooms')
        .select('id,title,room_number,price,building_id')
        .eq('owner_id', q.data!.owner)
        .order('room_number');
      if (error) throw error;
      return data as (Room & { building_id: string | null })[];
    },
  });
  const unlinked =
    rooms.data?.filter(
      (r) => !q.data?.list.some((x) => x.id === r.building_id),
    ) ?? [];
  const scope: Scope = {
    owner: q.data?.owner || '',
    building: b?.id || '',
    name: b?.name || '',
    rooms: rooms.data?.filter((r) => r.building_id === b?.id && (tab!=='dien-nuoc'||!portfolio||portfolio.rooms.some(room=>room.id===r.id&&room.status==='Đã cho thuê'))) || [],
    period,
  };
  return (
    <div className="flex min-h-screen bg-[#f6f8f5]">
      <DashboardSidebar role="owner" />
      <main className="ops">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex gap-1 items-center text-xs font-semibold text-green-800">
              <CheckCircle2 size={14} />
              Quản lý vận hành
            </span>
            <h1>K23 · {tabs[tab][1]}</h1>
          </div>
          {b && (
            <div className="flex max-w-full items-center gap-2">
              <Building2 size={20} />
              <select
                aria-label="Tòa nhà"
                value={b.id}
                onChange={(e) => set({ tab, toa: e.target.value })}
              >
                {q.data?.list.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <nav>
          {Object.entries(tabs).map(([key, [name]]) => (
            <Link
              key={key}
              aria-current={tab === key ? 'page' : undefined}
              to={'?tab=' + key + '&toa=' + scope.building}
            >
              {name}
            </Link>
          ))}
        </nav>
        {!q.isSuccess ? (
          <Pending q={q} />
        ) : !b ? (
          <article>
            Chưa có tòa nhà.{' '}
            <Link to="/chu-tro/toa-nha/tao-moi">Tạo tòa nhà</Link>
          </article>
        ) : (
          <>
            {(tab === 'dien-nuoc' || tab === 'chi-phi') && (
              <input
                type="month"
                aria-label="Kỳ tháng"
                value={period}
                onChange={(e) => {
                  if (e.target.value) setPeriod(e.target.value);
                }}
              />
            )}
            {rooms.isSuccess &&
              unlinked.length > 0 &&
              ['dien-nuoc', 'hop-dong', 'su-co'].includes(tab) && (
                <details key={b.id} className="my-4 rounded-xl bg-amber-50 p-4">
                  <summary className="cursor-pointer font-semibold">
                    {unlinked.length} phòng chưa liên kết đúng tòa nhà · Chọn
                    phòng
                  </summary>
                  <Form
                    action={'Liên kết với ' + b.shortLabel}
                    refresh={[
                      'operations-rooms',
                      'operations-meter',
                      'k23_meter_readings',
                      'k23_meter_readings_prev',
                    ]}
                    save={async (v) => {
                      const room = unlinked.find((r) => r.id === v.room);
                      if (!room) throw new Error('Vui lòng chọn phòng.');
                      const update = supabase
                        .from('rooms')
                        .update({ building_id: b.id })
                        .eq('id', room.id)
                        .eq('owner_id', scope.owner);
                      if (room.building_id == null)
                        update.is('building_id', null);
                      else update.eq('building_id', room.building_id);
                      const { error } = await update.select('id').single();
                      if (error) throw error;
                      useAppStore.getState().updateRoom(room.id, {
                        buildingId: b.id,
                        buildingName: b.name,
                      });
                    }}
                  >
                    <label>
                      Phòng cần liên kết
                      <select name="room" required defaultValue="">
                        <option disabled value="">
                          Chọn phòng
                        </option>
                        {unlinked.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.room_number} · {r.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <small>
                      Chỉ thay đổi tòa nhà của phòng đã chọn. Hãy kiểm tra địa
                      chỉ trước khi lưu.
                    </small>
                  </Form>
                </details>
              )}
            <div className="op-grid" key={b.id + period + tab}>
              {tab === 'nhan-vien' ? (
                <Staff {...scope} />
              ) : tab === 'chi-phi' ? (
                <Expenses {...scope} />
              ) : !rooms.isSuccess ? (
                <Pending q={rooms} />
              ) : tab === 'su-co' ? (
                <Issues {...scope} />
              ) : !scope.rooms.length ? (
                <article>
                  Chưa có phòng liên kết với tòa nhà này. Kiểm tra tòa nhà trong
                  phần sửa phòng.{' '}
                  <Link to={'/chu-tro/toa-nha/' + b.id}>Quản lý phòng</Link>
                  {tab === 'hop-dong' && (
                    <div>
                      <Link to="/chu-tro/hop-dong">Xem tất cả hợp đồng</Link>
                    </div>
                  )}
                </article>
              ) : tab === 'hop-dong' ? (
                <Contracts {...scope} drafts={drafts} setDrafts={setDrafts} />
              ) : (
                <Meters {...scope} />
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
