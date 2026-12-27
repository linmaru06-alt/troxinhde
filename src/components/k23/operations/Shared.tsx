import { roomLabel } from '../../../utils/roomLabel';
import React from 'react';
import { ChevronRight } from 'lucide-react';
import {
  useQueryClient,
  useMutation,
  UseQueryResult,
} from '@tanstack/react-query';
import { useAppStore } from '../../../store/useAppStore';
export const today = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
export const money = (n: number) => Number(n).toLocaleString('vi-VN') + ' đ';
export const date = (v: string) =>
  v.slice(0, 10).split('-').reverse().join('/');
export type Room = {
  id: string;
  title: string;
  price: number;
  room_number?: string;
};
export type Scope = {
  owner: string;
  building: string;
  name: string;
  rooms: Room[];
  period: string;
};
export const label = (r: Room) =>
  roomLabel(r.room_number, r.title);
export type Fields = Record<string, string>;
export function Pending({ q }: { q: UseQueryResult<unknown> }) {
  return q.isError ? (
    <div role="alert">
      Không thể tải dữ liệu. {q.error.message}{' '}
      <button onClick={() => q.refetch()}>Thử lại</button>
    </div>
  ) : (
    <p role="status">Đang tải…</p>
  );
}
export function Form({
  children,
  save,
  action,
  refresh,
  done,
}: {
  children: React.ReactNode;
  save: (v: Fields) => Promise<unknown>;
  action: string;
  refresh: string[];
  done?: () => void;
}) {
  const cache = useQueryClient();
  const toast = useAppStore((s) => s.showToast);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await Promise.all(
        refresh.map((k) => cache.invalidateQueries({ queryKey: [k] })),
      );
      toast('Đã lưu', action + ' thành công.', 'success');
      done?.();
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!mutation.isPending)
          mutation.mutate(
            Object.fromEntries(new FormData(e.currentTarget)) as Fields,
          );
      }}
    >
      <fieldset disabled={mutation.isPending}>
        {children}
        {mutation.isError && (
          <p role="alert">
            {mutation.error.message || 'Không thể lưu. Vui lòng thử lại.'}
          </p>
        )}
        <button className="primary">
          {mutation.isPending ? 'Đang lưu…' : action}
        </button>
      </fieldset>
    </form>
  );
}
export function Row({
  title,
  detail,
  active,
  onClick,
  tag,
}: {
  title: string;
  detail?: string;
  active?: boolean;
  onClick?: () => void;
  tag?: string;
}) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      {tag && <strong>{tag}</strong>}
      {onClick && <ChevronRight size={16} />}
    </>
  );
  return onClick ? (
    <button className="op-row" aria-pressed={!!active} onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="op-row">{content}</div>
  );
}
