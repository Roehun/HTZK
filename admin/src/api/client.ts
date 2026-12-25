import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import { message } from 'antd';

const TOKEN_KEY = 'htzk_admin_token';
const PROFILE_KEY = 'htzk_admin_profile';

export interface AdminProfile {
  id: string;
  account: string;
  name: string;
  roles: string[];
  mustChangePassword?: boolean;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export class ApiError extends Error {
  code: number;

  constructor(msg: string, code: number) {
    super(msg);
    this.name = 'ApiError';
    this.code = code;
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function setCachedProfile(profile: AdminProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function getCachedProfile(): AdminProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as AdminProfile) : null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PROFILE_KEY);
}

const http = axios.create({ baseURL: '/api', timeout: 60000 });

http.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

/** 过滤空字符串、null、undefined 的查询参数 */
export function cleanParams(params?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!params) {
    return undefined;
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    result[key] = value;
  }
  return result;
}

async function parseErrorPayload(data: unknown): Promise<{ message: string; code?: number }> {
  let payload = data;
  if (payload instanceof Blob) {
    try {
      payload = JSON.parse(await payload.text());
    } catch {
      payload = null;
    }
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    let msg = record.message ?? record.error;
    if (Array.isArray(msg)) {
      msg = msg.join('；');
    }
    if (typeof msg === 'string' && msg) {
      return { message: msg, code: typeof record.code === 'number' ? record.code : undefined };
    }
  }
  return { message: '请求失败，请稍后重试' };
}

interface RequestOptions extends AxiosRequestConfig {
  silent?: boolean;
  skipAuthRedirect?: boolean;
}

export async function request<T = unknown>(options: RequestOptions): Promise<T> {
  const { silent, skipAuthRedirect, ...config } = options;
  try {
    const response = await http.request(config);
    const data: unknown = response.data;
    if (data instanceof Blob || config.responseType === 'blob') {
      return data as T;
    }
    if (data && typeof data === 'object' && 'code' in (data as Record<string, unknown>)) {
      const envelope = data as { code: number; message?: string; data?: T };
      if (envelope.code === 0) {
        return envelope.data as T;
      }
      const msg = envelope.message || '请求失败';
      if (!silent) {
        message.error(msg);
      }
      throw new ApiError(msg, envelope.code);
    }
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    const axiosError = error as AxiosError;
    if (axiosError.isAxiosError && axiosError.response) {
      const status = axiosError.response.status;
      const parsed = await parseErrorPayload(axiosError.response.data);
      if (status === 401 && !skipAuthRedirect) {
        clearSession();
        message.error('登录状态已失效，请重新登录');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        throw new ApiError(parsed.message, 401);
      }
      const msg = parsed.message || `请求失败（${status}）`;
      if (!silent) {
        message.error(msg);
      }
      throw new ApiError(msg, status);
    }
    const msg = '网络异常，请检查后端服务是否正常';
    if (!silent) {
      message.error(msg);
    }
    throw new ApiError(msg, -1);
  }
}

/** 带 token 的二进制文件下载，自动解析 Content-Disposition 文件名 */
export async function downloadFile(url: string, params?: Record<string, unknown>, fallbackName = 'download.xlsx'): Promise<void> {
  try {
    const response = await http.get<Blob>(url, { params: cleanParams(params), responseType: 'blob' });
    const disposition = response.headers['content-disposition'] as string | undefined;
    let filename = fallbackName;
    if (disposition) {
      const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
      const plain = /filename="?([^;"]+)"?/i.exec(disposition);
      if (utf8?.[1]) {
        filename = decodeURIComponent(utf8[1]);
      } else if (plain?.[1]) {
        filename = plain[1];
      }
    }
    const objectUrl = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
    message.success('文件下载已开始');
  } catch (error) {
    const axiosError = error as AxiosError;
    let msg = '下载失败，请稍后重试';
    if (axiosError?.response) {
      const parsed = await parseErrorPayload(axiosError.response.data);
      msg = parsed.message || msg;
      if (axiosError.response.status === 401) {
        clearSession();
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }
    } else if (axiosError?.message) {
      msg = axiosError.message;
    }
    message.error(msg);
  }
}

/** multipart 上传，field 默认为后端约定的 file */
export function uploadFile<T = unknown>(url: string, file: File, field = 'file'): Promise<T> {
  const form = new FormData();
  form.append(field, file);
  return request<T>({ url, method: 'POST', data: form });
}