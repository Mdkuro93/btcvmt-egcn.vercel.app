// Cầu nối để store (không phải React) báo lỗi ra màn hình qua toast của App
type ToastKind = 'success' | 'error' | 'warning' | 'info';
type Handler = (message: string, type?: ToastKind) => void;

let handler: Handler | null = null;

export const setSyncNotifier = (h: Handler | null): void => {
  handler = h;
};

export const notifyUser = (message: string, type: ToastKind = 'error'): void => {
  if (handler) handler(message, type);
  else console.error('[notify]', message);
};