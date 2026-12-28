import {sample,write} from '../../../demo/ownerData';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { getOwnerIssues, createK23Issue } from '../../../demo/ownerApi';
import type { K23Issue } from '../../../types/k23Operations';
import { Scope, Form, Pending, Row, date, today, label } from './Shared';
const states = {
  pending: 'Mới báo',
  in_progress: 'Đang xử lý',
  resolved: 'Đã xong',
  rejected: 'Từ chối',
};
export function Issues({ owner, building, name, rooms }: Scope) {
  const q = useQuery({
    queryKey: ['k23_issues', owner],
    queryFn: () => getOwnerIssues(owner),
  });
  const [id, pick] = useState('');
  if (!q.isSuccess) return <Pending q={q} />;
  const list = q.data.filter((x) => x.building_id === building);
  const item =
    id === 'new' ? undefined : list.find((x) => x.id === id) || list[0];
  return (
    <>
      <article>
        <h2>
          {
            list.filter((x) => ['pending', 'in_progress'].includes(x.status))
              .length
          }{' '}
          yêu cầu chưa hoàn tất
        </h2>
        {rooms.length > 0 && (
          <button onClick={() => pick('new')}>
            <Plus size={16} />
            Báo sự cố
          </button>
        )}
        {!list.length && <p>Chưa có sự cố.</p>}
        {list.map((x) => (
          <Row
            key={x.id}
            title={x.title}
            detail={[x.room_number, date(x.created_at)]
              .filter(Boolean)
              .join(' · ')}
            tag={states[x.status]}
            active={item === x}
            onClick={() => pick(x.id)}
          />
        ))}
      </article>
      <aside
        key={
          item
            ? JSON.stringify([
                item.id,
                item.status,
                item.description,
                item.assigned_to,
              ])
            : 'new'
        }
      >
        <h2>{item?.title || 'Báo sự cố'}</h2>
        {item ? (
          <Form
            action="Cập nhật sự cố"
            refresh={['k23_issues', 'k23_expenses']}
            save={async (v) => {
              const note = v.note.trim();
              const status = v.status as K23Issue['status'];
              if(sample())return write(d=>{
                const row=d.issues.find(i=>i.id===item.id)!;
                row.status=status;row.assigned_to=v.assigned.trim();
                if(note)row.description=[row.description,note].filter(Boolean).join('\n');
              });
              const request = supabase
                .from('k23_issues')
                .update({
                  status,
                  assigned_to: v.assigned.trim() || null,
                  description: note
                    ? [item.description, today() + ' · ' + note]
                        .filter(Boolean)
                        .join('\n')
                    : undefined,
                  resolved_at:
                    status === 'resolved'
                      ? item.resolved_at || new Date().toISOString()
                      : null,
                })
                .eq('id', item.id)
                .eq('owner_id', owner)
                .eq('building_id', building)
                .eq('status', item.status);
              const { error } = await request.select('id').single();
              if (error) throw error;
            }}
          >
            <p className="whitespace-pre-line">{item.description}</p>
            <label>
              Người phụ trách
              <input name="assigned" defaultValue={item.assigned_to} />
            </label>
            <label>
              Trạng thái
              <select name="status" defaultValue={item.status}>
                {Object.entries(states).map(([k, s]) => (
                  <option key={k} value={k}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <small>Tiếp nhận · {date(item.created_at)}</small>
            {item.resolved_at && (
              <small>Hoàn tất · {date(item.resolved_at)}</small>
            )}
            <label>
              Ghi chú xử lý
              <textarea name="note" key={item.description} />
            </label>
          </Form>
        ) : rooms.length ? (
          <Form
            action="Gửi yêu cầu"
            refresh={['k23_issues']}
            save={async (v) => {
              const room = rooms.find((r) => r.id === v.room)!;
              if (!v.title.trim()) throw new Error('Nhập tiêu đề.');
              const created = await createK23Issue({
                building_id: building,
                owner_id: owner,
                building_name: name,
                room_id: room.id,
                room_number: room.room_number,
                title: v.title.trim(),
                description: v.description,
                status: 'pending',
                priority: 'medium',
                repair_cost: 0,
              });
              pick(created.id);
            }}
          >
            <label>
              Phòng
              <select name="room">
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {label(r)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tiêu đề
              <input required name="title" />
            </label>
            <label>
              Mô tả
              <textarea name="description" />
            </label>
          </Form>
        ) : (
          <p>Thêm phòng trước khi báo sự cố.</p>
        )}
      </aside>
    </>
  );
}
