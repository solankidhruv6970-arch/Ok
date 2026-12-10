export interface AppConfig {
  apiKey?: string;
  serverUrl?: string;
  serverToken?: string;
  userName: string;
  assistantName: string;
  systemPrompt: string;
  voiceName?: string;
  activeTopicOrScript?: string;
}

export type AppState = "idle" | "listening" | "processing" | "speaking" | "reconnecting";

export interface ChatMessage {
  id: string;
  sender: "user" | "zoya";
  text: string;
  timestamp?: number;
}

export interface PermissionSettings {
  screenVision: boolean;
  touchControl: boolean;
  mic: boolean;
  frontCamera: boolean;
  backCamera: boolean;
  voicePurification?: boolean;
}

export interface NativePermissionStatus {
  isNative: boolean;
  micGranted: boolean;
  cameraGranted: boolean;
  contactsGranted?: boolean;
  callPhoneGranted?: boolean;
  accessibilityEnabled: boolean;
  screenCaptureActive: boolean;
  exactAlarmsAllowed: boolean;
  batteryOptimizationIgnored: boolean;
}

export interface StandingRule {
  id: string;
  text: string;
  createdAt: number;
}

export interface TaskMemoryItem {
  id: string;
  text: string;
  createdAt: number;
  expiresAt: number;
}

export type GamingSkillStatus = "नया" | "सीख रही" | "ऑटो";

export interface GamingSkillItem {
  id: string;
  gameName: string;
  playCount: number;
  bestScore: number;
  status: GamingSkillStatus;
  strategyNotes?: string;
  updatedAt: number;
}

export interface LearnedSkillItem {
  id: string;
  name: string;
  steps: string[];
  successCount: number;
  lastUsedAt: number;
  updatedAt: number;
}

export interface SessionLogItem {
  id: string;
  startedAt: number;
  endedAt?: number;
  commands: string[];
  summary: string;
  messageCount: number;
}

export interface AutomationTaskItem {
  id: string;
  title: string;
  message: string;
  targetApp: string;
  phoneOrTarget?: string;
  scheduledTimeLabel: string;
  triggerAtMillis: number;
  status: "सक्रिय" | "पूरा हुआ" | "रद्द";
  createdAt: number;
}

export interface SensitiveActionConfirmation {
  id: string;
  actionName: string;
  description: string;
  reason: string;
  payload: Record<string, any>;
}
