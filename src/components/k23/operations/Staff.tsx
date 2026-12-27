import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import {
  getStaffAssignments,
  createStaffAssignment,
  updateStaffPermissions,
} from '../../../lib/api/k23Staff';
import type { StaffRoleType } from '../../../types/k23Staff';
import { Scope, Form, Pending, Row } from './Shared';
const rights = {
  can_record_meter: 'Chốt điện nước',
  can_manage_issues: 'Xử lý sự cố',
  can_collect_cash: 'Thu tiền mặt',
  can_view_revenue: 'Xem doanh thu',
};
const roles = { manager: 'Quản lý', security: 'Bảo vệ', accountant: 'Kế toán' };
export function Staff({ owner, building, name }: Scope) {
  const q = useQuery({
    queryKey: ['k23_staff_assignments', owner],
    queryFn: () => getStaffAssignments(owner),
  });
  const [id, pick] = useState('');
  if (!q.isSuccess) return <Pending q={q} />;
  const list = q.data.filter((x) => x.building_id === building);
  const item =
    id === 'new' ? undefined : list.find((x) => x.id === id) || list[0];
  const keys = Object.keys(rights) as (keyof typeof rights)[];
  return (
    <>
      <article>
        <h2>Danh sách nhân viên ({list.length})</h2>
        <button onClick={() => pick('new')}>
          <Plus size={16} />
          Thêm nhân viên
        </button>
        {list.map((x) => (
          <Row
            key={x.id}
            title={x.staff_name}
            detail={roles[x.role_type]}
            active={x === item}
            tag={keys.filter((k) => x[k]).length + '/4 quyền'}
            onClick={() => pick(x.id)}
          />
        ))}
      </article>
      <aside key={item?.id || 'new'}>
        <h2>{item?.staff_name || 'Thêm nhân viên'}</h2>
        <Form
          action={item ? 'Lưu phân quyền' : 'Lưu nhân viên'}
          refresh={['k23_staff_assignments', 'k23_staff']}
          save={async (v) => {
            const changes = {
              role_type: v.role as StaffRoleType,
              can_record_meter: !!v.can_record_meter,
              can_manage_issues: !!v.can_manage_issues,
              can_collect_cash: !!v.can_collect_cash,
              can_view_revenue: !!v.can_view_revenue,
            };
            if (item) return updateStaffPermissions(item.id, changes);
            if (!v.staff_name.trim()) throw new Error('Nhập tên nhân viên.');
            const created = await createStaffAssignment(owner, {
              ...changes,
              building_id: building,
              building_name: name,
              staff_name: v.staff_name.trim(),
              staff_phone: v.phone,
            });
            pick(created.id);
          }}
        >
          {!item && (
            <>
              <label>
                Họ tên
                <input name="staff_name" required />
              </label>
              <label>
                Điện thoại
                <input type="tel" required pattern="0[0-9]{9}" name="phone" />
              </label>
            </>
          )}
          <label>
            Vai trò
            <select name="role" defaultValue={item?.role_type}>
              {Object.entries(roles).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <p>Phạm vi · {name}</p>
          {keys.map((k) => (
            <label key={k} className="op-switch">
              {rights[k]}
              <input
                type="checkbox"
                role="switch"
                name={k}
                defaultChecked={item?.[k] ?? false}
              />
            </label>
          ))}
        </Form>
      </aside>
    </>
  );
}
