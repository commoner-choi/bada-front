import axios from "axios";
import { indexLevel, type ExperienceKey, type IndexLabel, type Spot } from "./marine-data";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

const ACCESS_TOKEN_KEY = "badamoyeo-access-token";
let refreshPromise: Promise<AuthResponse> | null = null;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  const url = String(config.url ?? "");
  if (token && !url.includes("/auth/")) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let sessionExpiredHandler: (message?: string) => void = () => {};

/**
 * 토큰 갱신까지 실패해 로그인이 끝났을 때 부른다. 화면은 사용자 정보를 지우고 로그인 화면으로 보낸다.
 * message 는 서버가 알려 준 까닭이다(예: 복사된 로그인 유지 토큰이 쓰여 서버가 로그인을 끊었다).
 */
export function onSessionExpired(handler: (message?: string) => void) {
  sessionExpiredHandler = handler;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    // /auth 요청의 401 은 만료가 아니라 틀린 비밀번호 같은 실패다. 여기서 갱신하면
    // 남아 있던 쿠키의 이전 계정 토큰이 저장돼, 다시 열었을 때 그 계정으로 로그인된다.
    if (error.response?.status === 401 && original && !original.__retried && !String(original.url ?? "").includes("/auth/")) {
      original.__retried = true;
      try {
        refreshPromise ??= authApi.refresh().finally(() => {
          refreshPromise = null;
        });
        const refreshed = await refreshPromise;
        setAccessToken(refreshed.accessToken);
        original.headers ??= {};
        original.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return apiClient(original);
      } catch (refreshError) {
        // 원래의 401 을 돌려주면 부른 쪽이 로그인이 끝난 것으로 안다. 갱신하지 못한 까닭을 돌려준다.
        if (!isLoginRejected(refreshError)) return Promise.reject(refreshError);
        clearAccessToken();
        sessionExpiredHandler((refreshError as { response?: { data?: { message?: unknown } } }).response?.data?.message as string | undefined);
        // 로그인 없이 볼 수 있는 화면은 토큰 없이 한 번 더 보내 그대로 보여 준다.
        if (original.headers) delete original.headers.Authorization;
        return apiClient(original);
      }
    }
    return Promise.reject(error);
  },
);

export type ApiExperience = "seaTravel" | "swimming" | "mudflat" | "scuba" | "fishing" | "surfing";
export type ApiSort = "ai" | "index" | "community" | "nearby";
export type AppSort = ApiSort | "distance";
export type ApiTimeSlot = "오전" | "오후";

export interface ApiUser {
  userId?: number | string;
  email: string;
  nickname: string;
  profileImageUrl?: string | null;
  provider?: string;
  createdAt?: string;
}

export interface AuthResponse {
  accessToken: string;
  user: ApiUser;
}

export interface ApiPost {
  postId?: number | string;
  id?: number | string;
  spotId?: number | string;
  spotName?: string | null;
  title?: string;
  content?: string;
  contentPreview?: string;
  imageUrl?: string | null;
  imageUrls?: string[];
  thumbnailUrl?: string | null;
  createdAt?: string;
  author?: string;
  nickname?: string;
  writer?: ApiUser & { writerId?: number | string };
  user?: ApiUser;
  commentCount?: number;
  likeCount?: number;
  liked?: boolean;
  comments?: ApiComment[];
}

export interface ApiComment {
  commentId?: number | string;
  id?: number | string;
  content: string;
  createdAt?: string;
  author?: string;
  nickname?: string;
  writer?: ApiUser & { writerId?: number | string };
  user?: ApiUser;
}

export interface AiChatResponse {
  content: string;
  createdAt?: string;
}

const apiExperienceMap: Record<ExperienceKey, ApiExperience> = {
  travel: "seaTravel",
  swimming: "swimming",
  mudflat: "mudflat",
  scuba: "scuba",
  fishing: "fishing",
  surfing: "surfing",
};

const appExperienceMap: Record<string, ExperienceKey> = {
  seaTravel: "travel",
  travel: "travel",
  swimming: "swimming",
  mudflat: "mudflat",
  scuba: "scuba",
  fishing: "fishing",
  surfing: "surfing",
};

export function toApiExperience(experience: ExperienceKey): ApiExperience {
  return apiExperienceMap[experience];
}

export function toApiSort(sort: AppSort): ApiSort {
  return sort === "distance" ? "nearby" : sort;
}

export function currentApiTimeSlot(now = new Date()): ApiTimeSlot {
  return now.getHours() < 12 ? "오전" : "오후";
}

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setAccessToken(token?: string) {
  if (token) localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
}

export function extractList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  for (const key of ["items", "content", "data", "posts", "comments", "spots", "markers", "results"]) {
    const value = obj[key];
    if (Array.isArray(value)) return value as T[];
    if (value && typeof value === "object") {
      const nested = extractList<T>(value);
      if (nested.length) return nested;
    }
  }
  return [];
}

/** 페이지 응답의 전체 개수. 목록만 온 응답이면 undefined */
/** 서버가 돌려준 HTTP 상태 코드. 응답이 없으면(네트워크 끊김 등) undefined 다. */
export function httpStatusOf(error: unknown): number | undefined {
  const status = (error as { response?: { status?: unknown } } | null)?.response?.status
  return typeof status === 'number' ? status : undefined
}

/**
 * 토큰 갱신 실패가 로그인이 끝났다는 뜻인지. 서버에 닿지 못했거나 서버가 잠깐 고장 난 것(5xx)은 아니다.
 * 서버는 토큰이 만료됐으면 401, 로그인 유지 쿠키가 없으면 400 을 준다.
 */
export function isLoginRejected(refreshError: unknown): boolean {
  const status = httpStatusOf(refreshError)
  return status === 400 || status === 401 || status === 403
}

/** 글 목록 한 번에 받는 수. 목록에 본문 전체가 있어 처음 화면이 빨리 뜨게 작게 둔다. */
const POST_PAGE_SIZE = 20;

/** 다음 글을 이어 받을 위치. 더 없으면 null 이다. */
export function nextCursorOf(payload: unknown): string | null {
  const value = (payload as { nextCursor?: unknown } | null)?.nextCursor;
  return typeof value === 'string' && value ? value : null;
}

export function totalCountOf(payload: unknown): number | undefined {
  const value = payload && typeof payload === "object" ? (payload as Record<string, unknown>).totalCount : undefined;
  return typeof value === "number" ? value : undefined;
}

export function unwrap<T>(payload: unknown): T {
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    for (const key of ["data", "result", "body"]) {
      if (obj[key] && typeof obj[key] === "object") return obj[key] as T;
    }
  }
  return payload as T;
}

export function normalizeSpot(raw: Record<string, unknown>, fallback?: Spot, preferredTimeSlot?: ApiTimeSlot): Spot {
  const source = flattenMetrics(raw, preferredTimeSlot, fallback?.experience);
  const experience = appExperienceMap[String(pick(source, ["experience"], fallback?.experience ?? "seaTravel"))] ?? "travel";
  const totalIndex = normalizeIndex(pick(source, ["totalIndex", "index", "indexLabel", "scoreLabel"], fallback?.totalIndex));
  const base = {
    id: String(pick(source, ["spotId", "id"], fallback?.id ?? crypto.randomUUID())),
    experience,
    name: String(pick(source, ["spotName", "name"], fallback?.name ?? "이름 없는 스팟")),
    region: String(pick(source, ["region", "address", "area"], fallback?.region ?? "-")),
    lat: numberValue(pick(source, ["lat", "latitude"], fallback?.lat), 36.2),
    lot: numberValue(pick(source, ["lng", "lon", "lot", "longitude"], fallback?.lot), 127.8),
    predcYmd: String(pick(source, ["forecastDate", "targetDate", "predcYmd", "date"], fallback?.predcYmd ?? "")),
    predcNoonSeCd: normalizeTimeSlot(pick(source, ["timeSlot", "predcNoonSeCd"], fallback?.predcNoonSeCd)),
    totalIndex,
    postCount: numberValue(pick(source, ["postCount", "commentCount"], fallback?.postCount), 0),
    favorite: booleanValue(pick(source, ["favorite", "favorited", "isFavorite"], fallback?.favorite ?? false)),
    aiReason: optionalStringValue(pick(source, ["aiReason", "aiSummaryReason"], fallback?.aiReason)),
    recommendationReason: optionalStringValue(pick(source, ["recommendationReason", "aiRecommendationReason"], fallback?.recommendationReason)),
  };

  return {
    ...fallback,
    ...base,
    tdlvHrCn: stringValue(pick(source, ["tdlvHrCn", "tide", "tideStage", "tideType", "tideName", "tideLevel", "tideTime", "물때"], fallbackField(fallback, "tdlvHrCn"))),
    avgArtmp: optionalNumberValue(pick(source, ["avgArtmp", "airTemperature", "avgAirTemperature", "airTemperatureMax", "temperature", "기온"], fallbackField(fallback, "avgArtmp"))),
    avgWspd: optionalNumberValue(pick(source, ["avgWspd", "windSpeed", "avgWindSpeed", "windSpeedMax", "풍속"], fallbackField(fallback, "avgWspd"))),
    avgWtem: optionalNumberValue(pick(source, ["avgWtem", "waterTemperature", "avgWaterTemperature", "waterTemperatureMax", "수온"], fallbackField(fallback, "avgWtem"))),
    avgWvhgt: optionalNumberValue(pick(source, ["avgWvhgt", "waveHeight", "avgWaveHeight", "waveHeightMax", "파고"], fallbackField(fallback, "avgWvhgt"))),
    avgCrsp: optionalNumberValue(pick(source, ["avgCrsp", "currentSpeed", "avgCurrentSpeed", "currentSpeedMax", "currentVelocity", "avgCurrentVelocity", "flowSpeed", "avgFlowSpeed", "유속"], fallbackField(fallback, "avgCrsp"))),
    weather: stringValue(pick(source, ["weather", "weatherText", "sky", "날씨"], fallbackField(fallback, "weather"))),
    maxWvhgt: optionalNumberValue(pick(source, ["maxWvhgt", "maxWaveHeight", "waveHeightMax", "waveHeight", "파고"], fallbackField(fallback, "maxWvhgt"))),
    maxWspd: optionalNumberValue(pick(source, ["maxWspd", "maxWindSpeed", "windSpeedMax", "windSpeed", "풍속"], fallbackField(fallback, "maxWspd"))),
    opnStat: stringValue(pick(source, ["opnStat", "openStatus", "openingStatus", "beachOpenStatus", "개장여부"], fallbackField(fallback, "opnStat"))),
    seafsTgfshNm: stringValue(pick(source, ["seafsTgfshNm", "targetFish", "targetFishNames", "fishName", "fishNames", "fishSpecies", "targetFishName", "targetFishSpecies", "대상어"], fallbackField(fallback, "seafsTgfshNm"))),
    minWvhgt: optionalNumberValue(pick(source, ["minWvhgt", "minWaveHeight", "waveHeightMin", "waveHeight", "파고"], fallbackField(fallback, "minWvhgt"))),
    minWtem: optionalNumberValue(pick(source, ["minWtem", "minWaterTemperature", "waterTemperatureMin", "waterTemperature", "수온"], fallbackField(fallback, "minWtem"))),
    maxWtem: optionalNumberValue(pick(source, ["maxWtem", "maxWaterTemperature", "waterTemperatureMax", "waterTemperature"], fallbackField(fallback, "maxWtem"))),
    minArtmp: optionalNumberValue(pick(source, ["minArtmp", "minAirTemperature", "airTemperatureMin", "airTemperature", "temperature", "기온"], fallbackField(fallback, "minArtmp"))),
    maxArtmp: optionalNumberValue(pick(source, ["maxArtmp", "maxAirTemperature", "airTemperatureMax", "airTemperature"], fallbackField(fallback, "maxArtmp"))),
    minWspd: optionalNumberValue(pick(source, ["minWspd", "minWindSpeed", "windSpeedMin"], fallbackField(fallback, "minWspd"))),
    maxWspd: optionalNumberValue(pick(source, ["maxWspd", "maxWindSpeed", "windSpeedMax", "windSpeed"], fallbackField(fallback, "maxWspd"))),
    minCrsp: optionalNumberValue(pick(source, ["minCrsp", "minCurrentSpeed", "currentSpeedMin", "currentSpeed", "minCurrentVelocity", "currentVelocity", "minFlowSpeed", "flowSpeed", "유속"], fallbackField(fallback, "minCrsp"))),
    maxCrsp: optionalNumberValue(pick(source, ["maxCrsp", "maxCurrentSpeed", "currentSpeedMax", "currentSpeed", "maxCurrentVelocity", "currentVelocity", "maxFlowSpeed", "flowSpeed"], fallbackField(fallback, "maxCrsp"))),
    mdftExprnBgngTm: stringValue(pick(source, ["mdftExprnBgngTm", "mdftExprnBgnTm", "mdftExprnBeginTm", "mudflatExperienceStartTime", "mudflatExperienceBeginTime", "experienceStartTime", "experienceBeginTime", "availableStartTime", "availableBeginTime", "startTime", "beginTime", "mudflatStartTime", "mudflatBeginTime", "체험시작", "체험시작시간"], fallbackField(fallback, "mdftExprnBgngTm"))),
    mdftExprnEndTm: stringValue(pick(source, ["mdftExprnEndTm", "mudflatExperienceEndTime", "experienceEndTime", "availableEndTime", "endTime", "mudflatEndTime", "체험종료", "체험종료시간"], fallbackField(fallback, "mdftExprnEndTm"))),
    avgWvpd: optionalNumberValue(pick(source, ["avgWvpd", "wavePeriod", "avgWavePeriod", "파주기"], fallbackField(fallback, "avgWvpd"))),
    grdCn: stringValue(pick(source, ["grdCn", "grade", "level", "recommendedLevel", "권장등급"], fallbackField(fallback, "grdCn"))),
  } as Spot;
}

export const authApi = {
  /** 가입 인증번호를 메일로 보낸다. 이미 가입한 이메일이면 409, 너무 자주 요청하면 429(Retry-After). */
  async requestSignupCode(email: string) {
    await apiClient.post("/auth/signup/code", { email });
  },
  async signup(body: { email: string; password: string; nickname: string; verificationCode: string }) {
    const { data } = await apiClient.post("/auth/signup", body);
    return unwrap<AuthResponse>(data);
  },
  /** 가입한 이메일이면 인증번호를 보낸다. 가입 여부와 상관없이 같은 응답이다. */
  async requestPasswordResetCode(email: string) {
    await apiClient.post("/auth/password-reset/code", { email });
  },
  /** 비밀번호를 바꾸고 로그인한다. 다른 기기의 로그인은 끊긴다. */
  async resetPassword(body: { email: string; verificationCode: string; newPassword: string; newPasswordConfirm: string }) {
    const { data } = await apiClient.post("/auth/password-reset", body);
    return unwrap<AuthResponse>(data);
  },
  async login(body: { email: string; password: string }) {
    const { data } = await apiClient.post("/auth/login", body);
    return unwrap<AuthResponse>(data);
  },
  async logout() {
    await apiClient.post("/auth/logout");
    clearAccessToken();
  },
  async refresh() {
    const { data } = await apiClient.post("/auth/refresh");
    return unwrap<AuthResponse>(data);
  },
  oauthUrl(provider: string) {
    return `${API_BASE_URL}/auth/oauth/${provider}`;
  },
};

export const userApi = {
  async me() {
    const { data } = await apiClient.get("/users/me");
    return unwrap<ApiUser>(data);
  },
  async updateMe(body: { nickname: string }) {
    const { data } = await apiClient.patch("/users/me", body);
    return unwrap<ApiUser>(data);
  },
  async uploadImage(file: File) {
    const form = new FormData();
    form.append("image", file);
    const { data } = await apiClient.post("/users/me/image", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return unwrap<{ profileImageUrl?: string }>(data);
  },
  // 서버가 다른 기기의 로그인을 끊으므로, 이 기기는 응답으로 받은 새 토큰으로 로그인을 이어 간다.
  async changePassword(body: { currentPassword: string; newPassword: string; newPasswordConfirm: string }) {
    const { data } = await apiClient.patch("/users/me/password", body);
    const response = unwrap<AuthResponse>(data);
    setAccessToken(response.accessToken);
    return response;
  },
  /** cursor 없이 부르면 처음부터, 응답의 nextCursor 를 넘기면 그 다음부터 받는다. */
  async posts(cursor?: string | null) {
    const { data } = await apiClient.get("/users/me/posts", { params: { pageSize: POST_PAGE_SIZE, cursor: cursor || undefined } });
    return { items: extractList<ApiPost>(data), totalCount: totalCountOf(data), nextCursor: nextCursorOf(data) };
  },
  async favoriteSpots(targetDate: string) {
    const { data } = await apiClient.get("/users/me/favorite-spots", { params: { page: 1, pageSize: 50, targetDate } });
    return extractList<Record<string, unknown>>(data);
  },
  async deleteMe(body: { password?: string }) {
    await apiClient.delete("/users/me", { data: body });
    clearAccessToken();
  },
};

/** 서버의 체험별 검색 결과 수를 화면 체험 이름으로 바꾼다. 화면에 없는 체험은 버린다. */
export function mapSearchSummary(rows: { experience: string; count: number }[]): { experience: ExperienceKey; count: number }[] {
  return rows.flatMap((row) => {
    const experience = appExperienceMap[row.experience];
    return experience ? [{ experience, count: Number(row.count) || 0 }] : [];
  });
}

export const spotApi = {
  /** 검색어가 어느 체험에 몇 곳 있는지(많은 순) */
  async searchSummary(keyword: string) {
    const { data } = await apiClient.get("/spots/search-summary", { params: { keyword } });
    return mapSearchSummary(Array.isArray(data) ? data : []);
  },
  async dashboard(experience: ExperienceKey, targetDate: string, sort: AppSort, limit = 6, loc?: { lat: number; lon: number } | null, timeSlot?: ApiTimeSlot) {
    const { data } = await apiClient.get("/dashboard", {
      params: paramsWithLocation({ experience: toApiExperience(experience), targetDate, sort: toApiSort(sort), limit, ...(timeSlot ? { timeSlot } : {}) }, loc),
    });
    return extractList<Record<string, unknown>>(data);
  },
  async markers(experience: ExperienceKey, targetDate: string, timeSlot?: ApiTimeSlot) {
    const params = { experience: toApiExperience(experience), targetDate, ...(timeSlot ? { timeSlot } : {}) };
    const { data } = await apiClient.get("/dashboard/markers", {
      params,
    });
    return extractList<Record<string, unknown>>(data);
  },
  async list(experience: ExperienceKey, targetDate: string, sort: AppSort, keyword = "", loc?: { lat: number; lon: number } | null, timeSlot?: ApiTimeSlot) {
    const { data } = await apiClient.get("/spots", {
      params: paramsWithLocation({ experience: toApiExperience(experience), targetDate, sort: toApiSort(sort), keyword, page: 1, pageSize: 100, ...(timeSlot ? { timeSlot } : {}) }, loc),
    });
    return extractList<Record<string, unknown>>(data);
  },
  async detail(spotId: string, targetDate: string) {
    const { data } = await apiClient.get(`/spots/${spotId}`, { params: { targetDate } });
    return unwrap<Record<string, unknown>>(data);
  },
  async favorite(spotId: string) {
    await apiClient.post(`/spots/${spotId}/favorite`);
  },
  async unfavorite(spotId: string) {
    await apiClient.delete(`/spots/${spotId}/favorite`);
  },
};

export const aiApi = {
  async chat(message: string) {
    const { data } = await apiClient.post("/ai/chat-completions", { message });
    return unwrap<AiChatResponse>(data);
  },
};

export const postApi = {
  /** 글 목록과 그 장소의 전체 글 수. 전체 글 수는 장소 카드의 "글 N" 을 맞추는 데 쓴다. */
  /** cursor 없이 부르면 처음부터, 응답의 nextCursor 를 넘기면 그 다음부터 받는다. */
  async list(spotId: string, cursor?: string | null) {
    const { data } = await apiClient.get(`/spots/${spotId}/posts`, { params: { pageSize: POST_PAGE_SIZE, cursor: cursor || undefined } });
    return { items: extractList<ApiPost>(data), totalCount: totalCountOf(data), nextCursor: nextCursorOf(data) };
  },
  async create(spotId: string, body: { title: string; content: string; imageUrl?: string | null; imageUrls?: string[] }) {
    const { data } = await apiClient.post(`/spots/${spotId}/posts`, body);
    return unwrap<ApiPost>(data);
  },
  async uploadImages(files: File[]) {
    const form = new FormData();
    for (const file of files) form.append("images", file);
    const { data } = await apiClient.post("/posts/images", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return unwrap<{ imageUrls: string[] }>(data).imageUrls ?? [];
  },
  async detail(postId: string) {
    const { data } = await apiClient.get(`/posts/${postId}`);
    return unwrap<ApiPost>(data);
  },
  async update(postId: string, body: { title: string; content: string; imageUrls: string[] }) {
    const { data } = await apiClient.patch(`/posts/${postId}`, body);
    return unwrap<ApiPost>(data);
  },
  async delete(postId: string) {
    await apiClient.delete(`/posts/${postId}`);
  },
  async like(postId: string) {
    await apiClient.post(`/posts/${postId}/likes`);
  },
  async unlike(postId: string) {
    await apiClient.delete(`/posts/${postId}/likes`);
  },
  async comments(postId: string) {
    const { data } = await apiClient.get(`/posts/${postId}/comments`);
    return extractList<ApiComment>(data);
  },
  async createComment(postId: string, body: { content: string }) {
    const { data } = await apiClient.post(`/posts/${postId}/comments`, body);
    return unwrap<ApiComment>(data);
  },
  async updateComment(commentId: string, body: { content: string }) {
    const { data } = await apiClient.patch(`/comments/${commentId}`, body);
    return unwrap<ApiComment>(data);
  },
  async deleteComment(commentId: string) {
    await apiClient.delete(`/comments/${commentId}`);
  },
};

function paramsWithLocation(params: Record<string, unknown>, loc?: { lat: number; lon: number } | null) {
  if (!loc) return params;
  return { ...params, userLat: loc.lat, userLng: loc.lon };
}

function flattenMetrics(source: Record<string, unknown>, preferredTimeSlot?: ApiTimeSlot, fallbackExperience?: ExperienceKey) {
  // 시간대별 예보(forecasts)는 고른 시간대 것만 아래 selectedForecast 로 읽는다.
  // 통째로 훑으면 첫 시간대(오전)의 값이 오후 예보에 없는 지표를 채워, 오후 수온이 오전 값으로 보였다.
  const { forecasts, ...raw } = source;
  const metrics = raw.metrics && typeof raw.metrics === "object" ? (raw.metrics as Record<string, unknown>) : {};
  const rawItem = firstItem(raw);
  const metricItem = firstItem(metrics);
  const rawValues = collectScalars(raw);
  const isFishing = (raw.experience ?? rawValues.experience ?? fallbackExperience) === "fishing";
  const forecast = selectedForecast(forecasts, preferredTimeSlot, isFishing);
  const forecastMetrics = objectValue(forecast.metrics);
  return {
    ...rawValues,
    ...collectScalars(metrics),
    ...collectScalars(rawItem),
    ...collectScalars(metricItem),
    ...collectScalars(forecast),
    ...collectScalars(forecastMetrics),
    ...raw,
    ...metrics,
    ...rawItem,
    ...metricItem,
    ...forecast,
    ...forecastMetrics,
  };
}

function selectedForecast(value: unknown, preferredTimeSlot: ApiTimeSlot | undefined, isFishing: boolean): Record<string, unknown> {
  if (!Array.isArray(value)) return {};
  const forecasts = value.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)));
  if (!forecasts.length) return {};
  const first = forecasts[0];
  const inTimeSlot = (timeSlot: ReturnType<typeof normalizeTimeSlot>) =>
    forecasts.filter((forecast) => normalizeTimeSlot(forecast.timeSlot) === timeSlot);
  const matches = preferredTimeSlot ? inTimeSlot(preferredTimeSlot) : [];
  if (!isFishing) return mergeForecasts(matches.length ? matches : [first]);
  return bestFishingForecast(matches.length ? matches : inTimeSlot(normalizeTimeSlot(first.timeSlot)));
}

function bestFishingForecast(forecasts: Record<string, unknown>[]) {
  // 같은 지수면 서버가 먼저 보낸 예보의 수치를 쓴다.
  const best = forecasts.reduce((best, forecast) =>
    indexLevel(normalizeIndex(forecast.totalIndex)) > indexLevel(normalizeIndex(best.totalIndex)) ? forecast : best,
  );
  return { ...best, metrics: { ...objectValue(best.metrics), ...targetFishMetrics(forecasts) } };
}

function mergeForecasts(forecasts: Record<string, unknown>[]) {
  const merged: Record<string, unknown> = {};
  const mergedMetrics: Record<string, unknown> = {};
  for (const forecast of forecasts) {
    Object.assign(merged, forecast);
    Object.assign(mergedMetrics, objectValue(forecast.metrics));
  }
  return { ...merged, metrics: { ...mergedMetrics, ...targetFishMetrics(forecasts) } };
}

function targetFishMetrics(forecasts: Record<string, unknown>[]) {
  const names = new Set<string>();
  for (const forecast of forecasts) {
    const fish = objectValue(forecast.metrics).targetFish ?? forecast.targetFish;
    if (fish !== undefined && fish !== null && fish !== "") names.add(String(fish));
  }
  return names.size ? { targetFish: [...names].join(", ") } : {};
}

function pick(source: Record<string, unknown>, keys: string[], fallback?: unknown) {
  const normalizedSource = normalizedEntries(source);
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== "") return value;
    const normalizedValue = normalizedSource[normalizeKey(key)];
    if (normalizedValue !== undefined && normalizedValue !== null && normalizedValue !== "") return normalizedValue;
  }
  return fallback;
}

function collectScalars(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") return {};
  if (Array.isArray(value)) return collectScalars(value[0]);
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (child && typeof child === "object") {
      Object.assign(out, collectScalars(child));
    } else {
      out[key] = child;
    }
  }
  return out;
}

function firstItem(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") return {};
  if (Array.isArray(value)) return objectValue(value[0]);
  const obj = value as Record<string, unknown>;
  const candidates = [
    obj.item,
    obj.items,
    objectValue(obj.items).item,
    obj.data,
    objectValue(obj.data).item,
    objectValue(obj.data).items,
  ];
  for (const candidate of candidates) {
    const found = Array.isArray(candidate) ? candidate[0] : candidate;
    if (found && typeof found === "object") return found as Record<string, unknown>;
  }
  return {};
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function normalizedEntries(source: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    out[normalizeKey(key)] = value;
  }
  return out;
}

function normalizeKey(key: string) {
  return key.toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
}

function normalizeIndex(value: unknown): IndexLabel {
  if (typeof value === "number") {
    if (value >= 80) return "매우좋음";
    if (value >= 60) return "좋음";
    if (value >= 40) return "보통";
    if (value >= 20) return "나쁨";
    return "매우나쁨";
  }
  const text = String(value ?? "");
  if (["매우좋음", "좋음", "보통", "나쁨", "매우나쁨"].includes(text)) return text as IndexLabel;
  if (["excellent", "veryGood", "VERY_GOOD"].includes(text)) return "매우좋음";
  if (["good", "GOOD"].includes(text)) return "좋음";
  if (["bad", "BAD"].includes(text)) return "나쁨";
  if (["veryBad", "VERY_BAD"].includes(text)) return "매우나쁨";
  return "예보 없음";
}

/** 값이 없거나 숫자가 아니면 null. 화면은 null 을 '-' 로 보여 준다. */
function optionalNumberValue(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const num = typeof value === "string" ? Number(value.replace(/[^\d.-]/g, "")) : Number(value);
  return Number.isFinite(num) ? num : null;
}

function numberValue(value: unknown, fallback: number) {
  const num = typeof value === "string" ? Number(value.replace(/[^\d.-]/g, "")) : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function stringValue(value: unknown) {
  return value === undefined || value === null || value === "" ? "-" : String(value);
}

function optionalStringValue(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  const text = String(value).trim();
  return text && text !== "-" ? text : undefined;
}

function booleanValue(value: unknown) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return Boolean(value);
}

function normalizeTimeSlot(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  const text = String(value);
  if (text === "AM" || text.toLowerCase() === "morning" || text.includes("오전")) return "오전";
  if (text === "PM" || text.toLowerCase() === "afternoon" || text.includes("오후")) return "오후";
  return text as Spot["predcNoonSeCd"];
}

function fallbackField(spot: Spot | undefined, key: string) {
  return spot ? (spot as unknown as Record<string, unknown>)[key] : undefined;
}
