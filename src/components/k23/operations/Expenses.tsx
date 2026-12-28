import {Proof,ScanForm} from '../Scan';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getOwnerExpenses,
  createK23Expense,
} from '../../../demo/ownerApi';
import type { K23Expense } from '../../../types/k23Operations';
import { Scope, Form, Pending, Row, date, today, money } from './Shared';
const categories = {
  repair: 'Sửa chữa',
  cleaning: 'Vệ sinh',
  utilities: 'Tiện ích',
  management: 'Quản lý',
  other: 'Khác',
};
export function Expenses({ owner, building, name, period }: Scope) {
  const q = useQuery({
    queryKey: ['k23_expenses', owner],
    queryFn: () => getOwnerExpenses(owner),
  });
  const [version, reset] = useState(0);
  if (!q.isSuccess) return <Pending q={q} />;
  const list = q.data.filter(
    (e) => e.building_id === building && e.expense_date.startsWith(period),
  );
  const total = list.reduce((s, e) => s + Number(e.amount), 0);
  return (
    <>
      <article>
        <small>Tổng chi trong tháng</small>
        <h2 className="text-green-800">{money(total)}</h2>
        {total > 0 && (
          <div className="flex rounded-full overflow-hidden my-4">
            {Object.entries(categories).map(([key, text], i) => {
              const n = list.reduce(
                (s, e) => s + (e.category === key ? Number(e.amount) : 0),
                0,
              );
              return (
                <div
                  key={key}
                  title={text + ' · ' + money(n)}
                  style={{
                    width: (n / total) * 100 + '%',
                    height: 9,
                    background: [
                      '#006d37',
                      '#69cd99',
                      '#eeb849',
                      '#89a7ea',
                      '#bccbc3',
                    ][i],
                  }}
                />
              );
            })}
          </div>
        )}
        {!list.length && <p>Chưa có khoản chi trong tháng.</p>}
        {list.map((e) => (
          <div key={e.id}>
            <Row
              title={e.title}
              tag={money(e.amount)}
              detail={date(e.expense_date) + ' · ' + categories[e.category]}
            />
            <Proof src={e.invoice_proof_url}/>{e.invoice_proof_url?.startsWith('https://') && (
              <a
                href={e.invoice_proof_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Xem hóa đơn
              </a>
            )}
          </div>
        ))}
      </article>
      <aside>
        <h2>Ghi khoản chi</h2>
        <Form
          key={version}
          refresh={['k23_expenses']}
          action="Thêm khoản chi"
          done={() => reset((v) => v + 1)}
          save={async (v) => {
            if (!v.title.trim() || !v.expense_date.startsWith(period))
              throw new Error('Nhập nội dung và chọn ngày trong kỳ đang xem.');
            const category = v.category as K23Expense['category'];
            await createK23Expense({
              owner_id: owner,
              building_id: building,
              building_name: name,
              title: v.title.trim(),
              category,
              category_name: categories[category],
              amount: +v.amount,
              expense_date: v.expense_date,
              invoice_proof_url: v.image || v.proof || undefined,
            });
          }}
        >
          <ScanForm kind="expense"/>
          <label>
            Nội dung chi
            <input required name="title" />
          </label>
          <label>
            Nhóm chi
            <select name="category">
              {Object.entries(categories).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ngày chi
            <input
              required
              name="expense_date"
              type="date"
              defaultValue={
                today().startsWith(period) ? today() : period + '-01'
              }
            />
          </label>
          <label>
            Số tiền (đ)
            <input required type="number" min="1" name="amount" />
          </label>
          <label>
            Liên kết hóa đơn (tùy chọn)
            <input
              type="url"
              name="proof"
              pattern="https://.+"
              placeholder="https://"
            />
          </label>
        </Form>
      </aside>
    </>
  );
}
