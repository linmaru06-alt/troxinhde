import React, { useState, useEffect } from 'react';
import { DashboardSidebar } from '../components/layout/DashboardSidebar';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Button } from '../components/ui/Button';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
  Globe,
  Database,
  Cpu,
  Clock,
} from 'lucide-react';

interface ServiceStatus {
  name: string;
  status: 'healthy' | 'degraded' | 'down' | 'unknown';
  latencyMs: number | null;
  description: string;
  lastChecked: string;
}

export const AdminSystemHealthPage: React.FC = () => {
  const [services, setServices] = useState<ServiceStatus[]>([]);
  const [isChecking, setIsChecking] = useState<boolean>(true);
  const [lastAutoCheck, setLastAutoCheck] = useState<Date>(new Date());

  const checkHealth = async () => {
    setIsChecking(true);
    const results: ServiceStatus[] = [];

    // 1. Kiểm tra Supabase Database
    const sbStart = performance.now();
    try {
      const { data, error } = await supabase.from('profiles').select('id').limit(1);
      const latency = Math.round(performance.now() - sbStart);
      results.push({
        name: 'Supabase Cloud Database (PostgreSQL)',
        status: error ? 'degraded' : 'healthy',
        latencyMs: latency,
        description: error ? `Cảnh báo: ${error.message}` : 'Kết nối ổn định, sẵn sàng phục vụ truy vấn RLS.',
        lastChecked: new Date().toLocaleTimeString('vi-VN'),
      });
    } catch (err: any) {
      results.push({
        name: 'Supabase Cloud Database (PostgreSQL)',
        status: 'down',
        latencyMs: Math.round(performance.now() - sbStart),
        description: `Lỗi kết nối mạng tới Supabase: ${err?.message || 'Không phản hồi'}`,
        lastChecked: new Date().toLocaleTimeString('vi-VN'),
      });
    }

    // A browser session cannot establish SMS delivery or service uptime.
    for (const name of ['Firebase Authentication (SMS OTP)', 'Supabase Storage']) {
      results.push({name, status: 'unknown', latencyMs: null,
        description: 'Chưa có phép kiểm tra độc lập cho dịch vụ này.',
        lastChecked: new Date().toLocaleTimeString('vi-VN')});
    }
    const start = performance.now();
    try {
      const response = await fetch('/', {method:'HEAD',cache:'no-store', signal: AbortSignal.timeout(8000)});
      results.push({name:'Website Vercel', status:response.ok ? 'healthy' : 'degraded',
        latencyMs:Math.round(performance.now()-start), description:'Trang chủ trả HTTP '+response.status,
        lastChecked:new Date().toLocaleTimeString('vi-VN')});
    } catch {
      results.push({name:'Website Vercel',status:'down',latencyMs:null,description:'Không nhận được phản hồi trang chủ.',
        lastChecked:new Date().toLocaleTimeString('vi-VN')});
    }
    setServices(results);
    setLastAutoCheck(new Date());
    setIsChecking(false);
  };

  useEffect(() => {
    checkHealth();
    // Tự động kiểm tra sau mỗi 60 giây
    const timer = setInterval(() => {
      checkHealth();
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex bg-gray-50 min-h-[calc(100vh-4rem)]">
      <DashboardSidebar role="admin" />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 overflow-y-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight flex items-center gap-2">
              <Activity className="w-7 h-7 text-[#006d37]" />
              Trạng Thái Hệ Thống (System Health)
            </h1>

          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            <span className="text-[11px] text-gray-400">
              Kiểm tra lần cuối: <strong>{lastAutoCheck.toLocaleTimeString('vi-VN')}</strong>
            </span>
            <Button
              variant="outline"
              size="sm"
              className="text-xs flex items-center gap-1.5"
              onClick={checkHealth}
              disabled={isChecking}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              Kiểm tra ngay
            </Button>
          </div>
        </div>

        <div role="status" className="rounded-2xl p-5 bg-slate-100">
          <h2 className="font-bold">{isChecking ? 'Đang kiểm tra…' :
            services.some(s => s.status === 'down' || s.status === 'degraded') ? 'Có dịch vụ cần kiểm tra' : 'Kết quả kiểm tra một phần'}</h2>
          <p>{services.filter(s => s.status === 'healthy').length}/{services.length} dịch vụ đã phản hồi thành công trong lần kiểm tra gần nhất.</p>
        </div>

        {/* Lưới các dịch vụ thành phần */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {services.map((srv) => (
            <div
              key={srv.name}
              className="bg-white rounded-3xl p-6 border border-gray-200 shadow-xs space-y-3 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-[#006d37]">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-gray-900">{srv.name}</h3>
                    <span className="text-[10px] text-gray-400">Kiểm tra lúc: {srv.lastChecked}</span>
                  </div>
                </div>

                <span className={srv.status === 'healthy' ? 'text-green-700' : 'text-amber-800'}>
                  {{healthy:'Đã phản hồi', degraded:'Có lỗi', down:'Mất kết nối', unknown:'Chưa kiểm tra'}[srv.status]}
                </span>
              </div>

              <p className="text-xs text-gray-600 leading-relaxed">{srv.description}</p>

              <div className="flex items-center justify-between pt-3 border-t border-gray-100 text-xs text-gray-500">
                <span className="flex items-center gap-1 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-gray-400" />
                  Độ trễ phản hồi:
                </span>
                <span className="font-mono font-bold text-gray-900">{srv.latencyMs === null ? '—' : srv.latencyMs + ' ms'}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Thông tin cấu hình môi trường bảo mật */}
        <div className="bg-white rounded-3xl p-6 border border-gray-200 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#006d37]" />
            Tiêu Chuẩn Bảo Mật Vận Hành
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 bg-gray-50 rounded-2xl space-y-1">
              <span className="text-gray-400 font-semibold block text-[11px]">Xác thực</span>
              <strong className="text-gray-900 block">Firebase Phone Auth</strong>
              <p className="text-[11px] text-gray-500">Mã hóa SMS OTP trực tiếp từ Google Cloud.</p>
            </div>
            <div className="p-3.5 bg-gray-50 rounded-2xl space-y-1">
              <span className="text-gray-400 font-semibold block text-[11px]">Bảo vệ CSDL</span>
              <strong className="text-gray-900 block">Row Level Security (RLS)</strong>
              <p className="text-[11px] text-gray-500">Chặn tuyệt đối truy cập trái phép cấp database.</p>
            </div>
            <div className="p-3.5 bg-gray-50 rounded-2xl space-y-1">
              <span className="text-gray-400 font-semibold block text-[11px]">Nhật ký</span>
              <strong className="text-gray-900 block">Immutable Audit Log</strong>
              <p className="text-[11px] text-gray-500">Không thể sửa hoặc xóa lịch sử thao tác của Admin.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
