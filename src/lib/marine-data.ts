// Experience-driven data model aligned with KHOA marine leisure API schemas.

export type ExperienceKey =
  | "travel"
  | "surfing"
  | "fishing"
  | "scuba"
  | "mudflat"
  | "swimming";

export const EXPERIENCE_LABELS: Record<ExperienceKey, string> = {
  travel: "바다 여행",
  surfing: "서핑",
  fishing: "바다 낚시",
  scuba: "스킨스쿠버",
  mudflat: "갯벌 체험",
  swimming: "해수욕",
};

export const EXPERIENCE_DESC: Record<ExperienceKey, string> = {
  travel: "전국 해안 여행지의 종합 기상·해양 지수",
  surfing: "파고·파주기·풍속 기반의 서핑 적합도",
  fishing: "물때·수온·대상어 정보 기반 낚시 지수",
  scuba: "수온·유속·파고로 평가한 스쿠버 다이빙 지수",
  mudflat: "갯벌 체험장 운영 시간과 기상 조건",
  swimming: "해수욕장 개장 여부와 기상·파고",
};

export type IndexLabel =
  | "매우좋음"
  | "좋음"
  | "보통"
  | "나쁨"
  | "매우나쁨"
  | "예보 없음";

export const INDEX_LEVEL: Record<IndexLabel, 0 | 1 | 2 | 3 | 4 | 5> = {
  "예보 없음": 0,
  매우나쁨: 1,
  나쁨: 2,
  보통: 3,
  좋음: 4,
  매우좋음: 5,
};

export interface BaseSpot {
  id: string;
  experience: ExperienceKey;
  name: string;
  region: string;
  lat: number;
  lot: number;
  predcYmd: string;
  predcNoonSeCd?: "오전" | "오후";
  totalIndex: IndexLabel;
  postCount?: number;
  favorite?: boolean;
  aiReason?: string;
  recommendationReason?: string;
}

/** 예보 지표. 응답에 없으면 null 이고 화면에는 '-' 로 보인다. */
export type Metric = number | null;

export interface TravelSpot extends BaseSpot {
  experience: "travel";
  tdlvHrCn: string;
  avgArtmp: Metric;
  avgWspd: Metric;
  avgWtem: Metric;
  avgWvhgt: Metric;
  avgCrsp: Metric;
  weather: string;
}

export interface SwimmingSpot extends BaseSpot {
  experience: "swimming";
  maxWvhgt: Metric;
  avgWtem: Metric;
  avgArtmp: Metric;
  maxWspd: Metric;
  opnStat: "개장" | "미개장";
}

export interface FishingSpot extends BaseSpot {
  experience: "fishing";
  seafsTgfshNm: string;
  tdlvHrCn: string;
  minWvhgt: Metric;
  maxWvhgt: Metric;
  minWtem: Metric;
  maxWtem: Metric;
  minArtmp: Metric;
  maxArtmp: Metric;
  minWspd: Metric;
  maxWspd: Metric;
  minCrsp?: Metric;
  maxCrsp?: Metric;
}

export interface MudflatSpot extends BaseSpot {
  experience: "mudflat";
  mdftExprnBgngTm: string;
  mdftExprnEndTm: string;
  minArtmp: Metric;
  maxArtmp: Metric;
  minWspd: Metric;
  maxWspd: Metric;
  weather: string;
}

export interface ScubaSpot extends BaseSpot {
  experience: "scuba";
  tdlvHrCn: string;
  minWvhgt: Metric;
  maxWvhgt: Metric;
  minCrsp: Metric;
  maxCrsp: Metric;
  minWtem: Metric;
  maxWtem: Metric;
}

export interface SurfingSpot extends BaseSpot {
  experience: "surfing";
  avgWvhgt: Metric;
  avgWvpd: Metric;
  avgWspd: Metric;
  avgWtem: Metric;
  grdCn: "입문" | "초급" | "중급" | "상급";
}

export type Spot =
  | TravelSpot
  | SwimmingSpot
  | FishingSpot
  | MudflatSpot
  | ScubaSpot
  | SurfingSpot;

export const indexLevel = (label: IndexLabel) => INDEX_LEVEL[label];

export const hasForecast = (spot: Spot) => INDEX_LEVEL[spot.totalIndex] > 0;

export const indexTone = (label: IndexLabel) => {
  const lv = INDEX_LEVEL[label];
  if (lv >= 4) return {
    bar: "bg-primary",
    text: "text-primary",
    chip: "bg-primary/10 text-primary border-primary/20",
  };
  if (lv === 3) return {
    bar: "bg-warning",
    text: "text-warning",
    chip: "bg-warning/10 text-warning border-warning/20",
  };
  if (lv === 0) return {
    bar: "bg-muted",
    text: "text-muted",
    chip: "bg-muted/10 text-muted border-muted/20",
  };
  return {
    bar: "bg-destructive",
    text: "text-destructive",
    chip: "bg-destructive/10 text-destructive border-destructive/20",
  };
};
