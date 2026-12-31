import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
  isRateLimit: boolean;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isRateLimit: false,
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    const raw = error?.message || '';
    const isRateLimit = /rate\s*exceeded|429|too\s*many\s*requests|dynamically\s*imported\s*module/i.test(
      raw
    );
    return {
      hasError: true,
      message: isRateLimit
        ? 'Koneksi ke server sedang dibatasi sementara atau modul gagal dimuat. Tunggu beberapa detik lalu coba muat ulang.'
        : 'Terjadi kendala saat menampilkan halaman ini. Silakan coba muat ulang.',
      isRateLimit,
    };
  }

  componentDidUpdate(prevProps: AppErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '', isRateLimit: false });
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex items-center justify-center py-16 px-4">
        <div className="max-w-md w-full bg-white border border-amber-200 rounded-2xl p-6 shadow-xs text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-700">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-sm font-bold text-neutral-900">
              {this.state.isRateLimit
                ? 'Permintaan Sedang Dibatasi Sementara'
                : 'Gagal Menampilkan Modul'}
            </h2>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {this.state.message}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '', isRateLimit: false })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#064E3B] hover:bg-[#043d2e] text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Lagi</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      </div>
    );
  }
}
