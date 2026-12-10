import {
  AutomationTaskItem,
  GamingSkillItem,
  GamingSkillStatus,
  LearnedSkillItem,
  PermissionSettings,
  SessionLogItem,
  StandingRule,
  TaskMemoryItem,
} from "../types";

const DAY_MS = 24 * 60 * 60 * 1000;
const MEMORY_TTL_MS = 7 * DAY_MS;

const KEYS = {
  STANDING_RULES: "zoya_standing_rules",
  TASK_MEMORIES: "zoya_task_memories",
  GAMING_SKILLS: "zoya_gaming_skills",
  LEARNED_SKILLS: "zoya_learned_skills",
  SESSION_LOGS: "zoya_session_logs",
  AUTOMATIONS: "zoya_automation_tasks",
  PERMISSIONS: "zoya_permission_prefs",
  LAST_REFINE_DAY: "zoya_last_skill_refine_day",
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`Failed saving ${key}:`, e);
  }
}

export function loadPermissionPrefs(): PermissionSettings {
  const loaded = readJson<PermissionSettings>(KEYS.PERMISSIONS, {
    screenVision: false,
    touchControl: false,
    mic: true,
    frontCamera: false,
    backCamera: false,
    voicePurification: true,
  });
  return {
    ...loaded,
    voicePurification: loaded.voicePurification !== false,
  };
}

export function savePermissionPrefs(next: PermissionSettings): PermissionSettings {
  writeJson(KEYS.PERMISSIONS, next);
  return next;
}

// -------------------------------------------------------------
// Standing Rules (हमेशा के नियम — केवल बोलकर जुड़ते/हटते हैं)
// -------------------------------------------------------------
export function loadStandingRules(): StandingRule[] {
  return readJson<StandingRule[]>(KEYS.STANDING_RULES, []);
}

export function addStandingRule(ruleText: string): StandingRule[] {
  const clean = ruleText.trim();
  if (!clean) return loadStandingRules();
  const current = loadStandingRules();
  const exists = current.some((r) => r.text.toLowerCase() === clean.toLowerCase());
  if (exists) return current;
  const updated: StandingRule[] = [
    {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      createdAt: Date.now(),
    },
    ...current,
  ];
  writeJson(KEYS.STANDING_RULES, updated);
  return updated;
}

export function removeStandingRuleByKeyword(keyword: string): {
  rules: StandingRule[];
  removedCount: number;
} {
  const clean = keyword.trim().toLowerCase();
  const current = loadStandingRules();
  if (!clean) return { rules: current, removedCount: 0 };

  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
  const kept = current.filter((rule) => {
    const lower = rule.text.toLowerCase();
    if (lower.includes(clean)) return false;
    if (tokens.length > 0 && tokens.every((t) => lower.includes(t))) return false;
    return true;
  });

  const removedCount = current.length - kept.length;
  if (removedCount > 0) {
    writeJson(KEYS.STANDING_RULES, kept);
  }
  return { rules: kept, removedCount };
}

// -------------------------------------------------------------
// 7-Day Task Memories (सिर्फ़ दिए गए आदेश और टास्क, 7 दिन बाद स्वतः डिलीट)
// -------------------------------------------------------------
export function loadTaskMemories(): TaskMemoryItem[] {
  const now = Date.now();
  const list = readJson<TaskMemoryItem[]>(KEYS.TASK_MEMORIES, []);
  const valid = list.filter((item) => item && item.expiresAt > now);
  if (valid.length !== list.length) {
    writeJson(KEYS.TASK_MEMORIES, valid);
  }
  return valid.sort((a, b) => b.createdAt - a.createdAt);
}

export function addTaskMemory(text: string): TaskMemoryItem[] {
  const clean = text.trim();
  if (!clean) return loadTaskMemories();
  const now = Date.now();
  const current = loadTaskMemories();
  const filtered = current.filter((m) => m.text.toLowerCase() !== clean.toLowerCase());
  const next: TaskMemoryItem[] = [
    {
      id: `mem-${now}-${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      createdAt: now,
      expiresAt: now + MEMORY_TTL_MS,
    },
    ...filtered,
  ];
  writeJson(KEYS.TASK_MEMORIES, next);
  return next;
}

export function deleteTaskMemory(id: string): TaskMemoryItem[] {
  const next = loadTaskMemories().filter((m) => m.id !== id);
  writeJson(KEYS.TASK_MEMORIES, next);
  return next;
}

export function formatRemainingDaysHindi(expiresAt: number): string {
  const diff = expiresAt - Date.now();
  if (diff <= 0) return "समाप्त";
  const days = Math.ceil(diff / DAY_MS);
  if (days <= 1) return "1 दिन बाकी";
  return `${days} दिन बाकी`;
}

export function formatDateHindi(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleDateString("hi-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

export function formatDateTimeHindi(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString("hi-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

// -------------------------------------------------------------
// Gaming Skills (हमेशा के लिए रहती हैं जब तक यूज़र चेकबॉक्स से न हटाए)
// -------------------------------------------------------------
export function loadGamingSkills(): GamingSkillItem[] {
  return readJson<GamingSkillItem[]>(KEYS.GAMING_SKILLS, []);
}

export function upsertGamingSkill(params: {
  gameName: string;
  score?: number;
  status?: GamingSkillStatus;
  strategyNotes?: string;
  incrementPlay?: boolean;
}): GamingSkillItem[] {
  const cleanName = params.gameName.trim();
  if (!cleanName) return loadGamingSkills();
  const list = loadGamingSkills();
  const idx = list.findIndex((g) => g.gameName.toLowerCase() === cleanName.toLowerCase());
  const now = Date.now();

  if (idx >= 0) {
    const existing = list[idx];
    const nextPlayCount =
      params.incrementPlay === false ? existing.playCount : existing.playCount + 1;
    const nextScore =
      typeof params.score === "number"
        ? Math.max(existing.bestScore, params.score)
        : existing.bestScore;
    let nextStatus: GamingSkillStatus = params.status || existing.status;
    if (!params.status && existing.status === "नया" && nextPlayCount >= 2) {
      nextStatus = "सीख रही";
    }
    list[idx] = {
      ...existing,
      playCount: nextPlayCount,
      bestScore: nextScore,
      status: nextStatus,
      strategyNotes: params.strategyNotes?.trim() || existing.strategyNotes,
      updatedAt: now,
    };
  } else {
    list.unshift({
      id: `game-${now}-${Math.random().toString(36).slice(2, 6)}`,
      gameName: cleanName,
      playCount: params.incrementPlay === false ? 0 : 1,
      bestScore: typeof params.score === "number" ? params.score : 0,
      status: params.status || "नया",
      strategyNotes: params.strategyNotes?.trim(),
      updatedAt: now,
    });
  }

  writeJson(KEYS.GAMING_SKILLS, list);
  return list;
}

// -------------------------------------------------------------
// Learned Workflow Skills + Daily Self-Refinement
// -------------------------------------------------------------
export function loadLearnedSkills(): LearnedSkillItem[] {
  return readJson<LearnedSkillItem[]>(KEYS.LEARNED_SKILLS, []);
}

export function saveLearnedSkill(name: string, steps: string[]): LearnedSkillItem[] {
  const cleanName = name.trim();
  const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);
  if (!cleanName || cleanSteps.length === 0) return loadLearnedSkills();

  const list = loadLearnedSkills();
  const idx = list.findIndex((s) => s.name.toLowerCase() === cleanName.toLowerCase());
  const now = Date.now();

  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      steps: cleanSteps,
      successCount: list[idx].successCount + 1,
      lastUsedAt: now,
      updatedAt: now,
    };
  } else {
    list.unshift({
      id: `skill-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      steps: cleanSteps,
      successCount: 1,
      lastUsedAt: now,
      updatedAt: now,
    });
  }

  writeJson(KEYS.LEARNED_SKILLS, list);
  return list;
}

export function refineSkillsDaily(): void {
  const todayKey = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(KEYS.LAST_REFINE_DAY) === todayKey) return;

    // 1. Clean duplicate consecutive steps in learned skills and prioritize high-success ones
    const skills = loadLearnedSkills()
      .map((skill) => {
        const dedupedSteps: string[] = [];
        for (const step of skill.steps) {
          const normalized = step.trim();
          if (normalized && dedupedSteps[dedupedSteps.length - 1] !== normalized) {
            dedupedSteps.push(normalized);
          }
        }
        return {
          ...skill,
          steps: dedupedSteps,
          updatedAt: Date.now(),
        };
      })
      .filter((s) => s.steps.length > 0)
      .sort((a, b) => b.successCount - a.successCount);
    writeJson(KEYS.LEARNED_SKILLS, skills);

    // 2. Refine gaming notes (trim clutter & promote repeated practice)
    const games = loadGamingSkills().map((game) => ({
      ...game,
      strategyNotes: game.strategyNotes
        ? game.strategyNotes.replace(/\s+/g, " ").trim().slice(0, 260)
        : undefined,
    }));
    writeJson(KEYS.GAMING_SKILLS, games);

    // 3. Auto-prune expired 7-day task memories
    loadTaskMemories();

    localStorage.setItem(KEYS.LAST_REFINE_DAY, todayKey);
  } catch (e) {
    console.warn("Daily skill refinement skipped:", e);
  }
}

// -------------------------------------------------------------
// Session Logs (ऐप कब चालू हुआ, क्या बात हुई, क्या कमांड मिला)
// -------------------------------------------------------------
export function loadSessionLogs(): SessionLogItem[] {
  return readJson<SessionLogItem[]>(KEYS.SESSION_LOGS, []);
}

export function createSessionLog(): SessionLogItem {
  const logs = loadSessionLogs();
  const item: SessionLogItem = {
    id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    startedAt: Date.now(),
    commands: [],
    summary: "सेशन शुरू हुआ",
    messageCount: 0,
  };
  const updated = [item, ...logs].slice(0, 40);
  writeJson(KEYS.SESSION_LOGS, updated);
  return item;
}

export function updateSessionLog(
  sessionId: string,
  patch: {
    command?: string;
    summary?: string;
    incrementMessage?: boolean;
    ended?: boolean;
  }
): SessionLogItem[] {
  const logs = loadSessionLogs();
  const idx = logs.findIndex((l) => l.id === sessionId);
  if (idx < 0) return logs;

  const existing = logs[idx];
  const nextCommands =
    patch.command && patch.command.trim()
      ? [...existing.commands, patch.command.trim()].slice(-12)
      : existing.commands;

  logs[idx] = {
    ...existing,
    commands: nextCommands,
    summary: patch.summary?.trim() || existing.summary,
    messageCount: patch.incrementMessage ? existing.messageCount + 1 : existing.messageCount,
    endedAt: patch.ended ? Date.now() : existing.endedAt,
  };
  writeJson(KEYS.SESSION_LOGS, logs);
  return logs;
}

// -------------------------------------------------------------
// Automation Tasks (Scheduled alarms & background jobs)
// -------------------------------------------------------------
export function loadAutomations(): AutomationTaskItem[] {
  return readJson<AutomationTaskItem[]>(KEYS.AUTOMATIONS, []);
}

export function addAutomationTask(task: Omit<AutomationTaskItem, "id" | "createdAt">): AutomationTaskItem[] {
  const list = loadAutomations();
  const created: AutomationTaskItem = {
    ...task,
    id: `auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  };
  const next = [created, ...list];
  writeJson(KEYS.AUTOMATIONS, next);
  return next;
}

export function deleteAutomationTask(id: string): AutomationTaskItem[] {
  const next = loadAutomations().filter((t) => t.id !== id);
  writeJson(KEYS.AUTOMATIONS, next);
  return next;
}

// -------------------------------------------------------------
// Clear All Memories (with optional Gaming Skills checkbox!)
// -------------------------------------------------------------
export function clearAllMemories(includeGamingSkills: boolean): void {
  try {
    localStorage.removeItem(KEYS.STANDING_RULES);
    localStorage.removeItem(KEYS.TASK_MEMORIES);
    localStorage.removeItem(KEYS.SESSION_LOGS);
    localStorage.removeItem("zoya_chat_history");
    if (includeGamingSkills) {
      localStorage.removeItem(KEYS.GAMING_SKILLS);
      localStorage.removeItem(KEYS.LEARNED_SKILLS);
    }
  } catch (e) {
    console.warn("Failed clearing all memories:", e);
  }
}

// -------------------------------------------------------------
// Prompt Context Builder for Gemini Live & Chat
// -------------------------------------------------------------
export function buildMemoryContextForPrompt(): string {
  const memories = loadTaskMemories().slice(0, 10);
  const skills = loadLearnedSkills().slice(0, 6);
  const games = loadGamingSkills().slice(0, 6);

  const sections: string[] = [];

  if (memories.length > 0) {
    sections.push(
      `[7-DAY TASK MEMORIES]\n` +
        memories.map((m) => `- ${m.text} (${formatRemainingDaysHindi(m.expiresAt)})`).join("\n")
    );
  }
  if (skills.length > 0) {
    sections.push(
      `[LEARNED PHONE/APP WORKFLOW SKILLS]\n` +
        skills.map((s) => `- ${s.name}: ${s.steps.join(" -> ")}`).join("\n")
    );
  }
  if (games.length > 0) {
    sections.push(
      `[LEARNED GAMING SKILLS]\n` +
        games
          .map(
            (g) =>
              `- ${g.gameName} (${g.status}, स्कोर ${g.bestScore}, खेला ${g.playCount} बार)${
                g.strategyNotes ? `: ${g.strategyNotes}` : ""
              }`
          )
          .join("\n")
    );
  }

  return sections.join("\n\n");
}
