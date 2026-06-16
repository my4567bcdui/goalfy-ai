import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Archive,
  Boxes,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  FileText,
  Goal,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Sparkles,
  Wand2
} from "lucide-react";
import "./styles.css";

const API_BASE = "http://localhost:8787/api";

type View = "projects" | "new" | "execute" | "scenarios" | "tools";
type ProjectStatus =
  | "draft"
  | "waiting_plan_confirm"
  | "ready"
  | "running"
  | "waiting_user_confirm"
  | "completed"
  | "failed";
type StepStatus = "pending" | "running" | "waiting_confirm" | "completed" | "failed" | "skipped";

type PlanStep = {
  id: string;
  order: number;
  title: string;
  description: string;
  status: StepStatus;
  requiresConfirmation: boolean;
  toolType: string;
  output: string;
};

type ExecutionLog = {
  id: string;
  type: string;
  message: string;
  stepId?: string | null;
  payload?: Record<string, unknown>;
  createdAt: string;
};

type Project = {
  id: string;
  title: string;
  goal: string;
  scenarioType: string;
  status: ProjectStatus;
  currentStepId: string | null;
  finalOutput: string;
  steps: PlanStep[];
  logs: ExecutionLog[];
  createdAt: string;
  updatedAt: string;
};

type ScenarioPack = {
  id: string;
  name: string;
  description: string;
  sourceProjectId: string;
  stepsTemplate: PlanStep[];
  tools: string[];
  createdAt: string;
};

type ToolAsset = {
  id: string;
  name: string;
  type: string;
  description: string;
  enabled: boolean;
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || body.error || "Request failed");
  }

  return response.json();
}

function statusLabel(status: ProjectStatus | StepStatus) {
  const labels: Record<string, string> = {
    draft: "草稿",
    waiting_plan_confirm: "待确认计划",
    ready: "待执行",
    running: "执行中",
    waiting_user_confirm: "等待确认",
    completed: "已完成",
    failed: "失败",
    pending: "等待中",
    waiting_confirm: "待确认",
    skipped: "已跳过"
  };
  return labels[status] || status;
}

function toolLabel(type: string) {
  const labels: Record<string, string> = {
    none: "无工具",
    mock_search: "搜索工具",
    mock_analysis: "分析工具",
    mock_document: "文档工具",
    llm_generate: "LLM 生成"
  };
  return labels[type] || type;
}

function useAsyncAction() {
  const [busy, setBusy] = useState(false);
  const run = async <T,>(action: () => Promise<T>) => {
    setBusy(true);
    try {
      return await action();
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function App() {
  const [view, setView] = useState<View>("projects");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [scenarioPacks, setScenarioPacks] = useState<ScenarioPack[]>([]);
  const [tools, setTools] = useState<ToolAsset[]>([]);
  const [error, setError] = useState("");

  const selectedProject = projects.find((project) => project.id === selectedProjectId) || projects[0];

  const refresh = async () => {
    const [projectList, packList, toolList] = await Promise.all([
      request<Project[]>("/projects"),
      request<ScenarioPack[]>("/scenario-packs"),
      request<ToolAsset[]>("/tools")
    ]);
    setProjects(projectList);
    setScenarioPacks(packList);
    setTools(toolList);
    if (!selectedProjectId && projectList[0]) {
      setSelectedProjectId(projectList[0].id);
    }
  };

  useEffect(() => {
    refresh().catch((caught) => setError(caught.message));
  }, []);

  const openProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setView("execute");
  };

  const nav = [
    { id: "projects" as const, label: "项目", icon: Goal },
    { id: "new" as const, label: "新建目标", icon: Plus },
    { id: "execute" as const, label: "执行台", icon: Play },
    { id: "scenarios" as const, label: "场景包", icon: Archive },
    { id: "tools" as const, label: "能力资产", icon: Boxes }
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Sparkles size={20} />
          </div>
          <div>
            <strong>Goalfy Demo</strong>
            <span>目标执行平台</span>
          </div>
        </div>

        <nav className="nav">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={view === item.id ? "nav-item active" : "nav-item"}
                onClick={() => setView(item.id)}
              >
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-note">
          <Wand2 size={16} />
          <span>核心闭环：目标、计划、执行、确认、沉淀、复用。</span>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">GoalfyAI-like MVP</p>
            <h1>{pageTitle(view)}</h1>
          </div>
          <button className="icon-button" onClick={() => refresh().catch((caught) => setError(caught.message))}>
            <RefreshCw size={17} />
            刷新
          </button>
        </header>

        {error && (
          <div className="error-banner">
            <CircleAlert size={17} />
            {error}
          </div>
        )}

        {view === "projects" && <ProjectsView projects={projects} onOpen={openProject} onNew={() => setView("new")} />}
        {view === "new" && (
          <NewProjectView
            onCreated={(project) => {
              setProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]);
              setSelectedProjectId(project.id);
              setView("execute");
            }}
            onError={setError}
          />
        )}
        {view === "execute" && selectedProject && (
          <ExecutionView
            project={selectedProject}
            onProjectChanged={(project) => {
              setProjects((current) => current.map((item) => (item.id === project.id ? project : item)));
              setSelectedProjectId(project.id);
            }}
            onPackSaved={(pack) => setScenarioPacks((current) => [pack, ...current])}
            onError={setError}
          />
        )}
        {view === "execute" && !selectedProject && <EmptyState title="还没有项目" action="去新建目标" onClick={() => setView("new")} />}
        {view === "scenarios" && (
          <ScenarioPackView
            packs={scenarioPacks}
            onRun={(project) => {
              setProjects((current) => [project, ...current]);
              setSelectedProjectId(project.id);
              setView("execute");
            }}
            onError={setError}
          />
        )}
        {view === "tools" && (
          <ToolsView
            tools={tools}
            onToggle={(tool) => setTools((current) => current.map((item) => (item.id === tool.id ? tool : item)))}
            onError={setError}
          />
        )}
      </main>
    </div>
  );
}

function pageTitle(view: View) {
  const labels: Record<View, string> = {
    projects: "项目列表",
    new: "新建目标项目",
    execute: "项目执行台",
    scenarios: "场景包",
    tools: "能力资产"
  };
  return labels[view];
}

function ProjectsView({ projects, onOpen, onNew }: { projects: Project[]; onOpen: (id: string) => void; onNew: () => void }) {
  if (!projects.length) {
    return <EmptyState title="还没有项目" action="创建第一个目标" onClick={onNew} />;
  }

  return (
    <section className="content-grid">
      {projects.map((project) => (
        <article className="project-card" key={project.id}>
          <div className="card-row">
            <span className={`status ${project.status}`}>{statusLabel(project.status)}</span>
            <span className="muted">{new Date(project.createdAt).toLocaleString()}</span>
          </div>
          <h2>{project.title}</h2>
          <p>{project.goal}</p>
          <div className="metrics">
            <span>{project.steps.length} 个步骤</span>
            <span>{project.logs.length} 条日志</span>
          </div>
          <button className="primary-button" onClick={() => onOpen(project.id)}>
            打开执行台
            <ChevronRight size={16} />
          </button>
        </article>
      ))}
    </section>
  );
}

function NewProjectView({
  onCreated,
  onError
}: {
  onCreated: (project: Project) => void;
  onError: (message: string) => void;
}) {
  const [goal, setGoal] = useState("帮我为一家跨境电商品牌制定 Google Ads 投放优化方案");
  const [title, setTitle] = useState("跨境电商 Google Ads 投放优化");
  const [scenarioType, setScenarioType] = useState("marketing");
  const { busy, run } = useAsyncAction();

  const create = async () => {
    try {
      await run(async () => {
        const project = await request<Project>("/projects", {
          method: "POST",
          body: JSON.stringify({ title, goal, scenarioType })
        });
        const withPlan = await request<Project>(`/projects/${project.id}/generate-plan`, {
          method: "POST"
        });
        onCreated(withPlan);
      });
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "创建失败");
    }
  };

  return (
    <section className="create-shell">
      <div className="create-panel">
        <p className="eyebrow">目标不是 prompt，而是项目入口</p>
        <h2>描述你想完成的业务目标</h2>
        <label>
          项目名称
          <input value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label>
          场景类型
          <select value={scenarioType} onChange={(event) => setScenarioType(event.target.value)}>
            <option value="marketing">营销方案</option>
            <option value="research">调研报告</option>
          </select>
        </label>
        <label>
          目标描述
          <textarea value={goal} onChange={(event) => setGoal(event.target.value)} rows={8} />
        </label>
        <button className="primary-button large" onClick={create} disabled={busy || !goal.trim()}>
          {busy ? <Loader2 className="spin" size={18} /> : <Sparkles size={18} />}
          生成执行计划
        </button>
      </div>
      <div className="hint-panel">
        <h3>Demo 会展示什么</h3>
        <ul>
          <li>AI 将目标拆成可编辑计划</li>
          <li>关键工具调用前需要人工确认</li>
          <li>执行过程有日志和步骤产出</li>
          <li>完成后可保存为场景包复用</li>
        </ul>
      </div>
    </section>
  );
}

function ExecutionView({
  project,
  onProjectChanged,
  onPackSaved,
  onError
}: {
  project: Project;
  onProjectChanged: (project: Project) => void;
  onPackSaved: (pack: ScenarioPack) => void;
  onError: (message: string) => void;
}) {
  const [editingSteps, setEditingSteps] = useState(project.steps);
  const { busy, run } = useAsyncAction();

  useEffect(() => {
    setEditingSteps(project.steps);
  }, [project.id, project.steps]);

  const waitingStep = project.steps.find((step) => step.status === "waiting_confirm");
  const canEdit = project.status === "waiting_plan_confirm" || project.status === "draft";
  const canSavePack = project.status === "completed";

  const mutate = async (action: () => Promise<Project>) => {
    try {
      const updated = await run(action);
      onProjectChanged(updated);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "操作失败");
    }
  };

  const saveSteps = async () => {
    await mutate(() =>
      request<Project>(`/projects/${project.id}/steps`, {
        method: "PATCH",
        body: JSON.stringify({ steps: editingSteps })
      })
    );
  };

  const savePack = async () => {
    try {
      const pack = await run(() =>
        request<ScenarioPack>(`/projects/${project.id}/save-as-scenario-pack`, {
          method: "POST"
        })
      );
      onPackSaved(pack);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "保存场景包失败");
    }
  };

  return (
    <section className="execution-layout">
      <aside className="steps-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Plan</p>
            <h2>执行计划</h2>
          </div>
          <span className={`status ${project.status}`}>{statusLabel(project.status)}</span>
        </div>

        <div className="step-list">
          {(canEdit ? editingSteps : project.steps).map((step, index) => (
            <div className={`step-item ${step.status}`} key={step.id}>
              <div className="step-index">{index + 1}</div>
              <div className="step-body">
                {canEdit ? (
                  <>
                    <input
                      value={step.title}
                      onChange={(event) =>
                        setEditingSteps((current) =>
                          current.map((item) => (item.id === step.id ? { ...item, title: event.target.value } : item))
                        )
                      }
                    />
                    <textarea
                      value={step.description}
                      rows={3}
                      onChange={(event) =>
                        setEditingSteps((current) =>
                          current.map((item) =>
                            item.id === step.id ? { ...item, description: event.target.value } : item
                          )
                        )
                      }
                    />
                    <div className="inline-controls">
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={step.requiresConfirmation}
                          onChange={(event) =>
                            setEditingSteps((current) =>
                              current.map((item) =>
                                item.id === step.id ? { ...item, requiresConfirmation: event.target.checked } : item
                              )
                            )
                          }
                        />
                        关键确认
                      </label>
                      <span>{toolLabel(step.toolType)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <strong>{step.title}</strong>
                    <p>{step.description}</p>
                    <div className="card-row">
                      <span>{toolLabel(step.toolType)}</span>
                      <span className={`status ${step.status}`}>{statusLabel(step.status)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="action-row">
          {canEdit && (
            <>
              <button className="secondary-button" onClick={saveSteps} disabled={busy}>
                <Save size={16} />
                保存修改
              </button>
              <button
                className="primary-button"
                onClick={() => mutate(() => request<Project>(`/projects/${project.id}/confirm-plan`, { method: "POST" }))}
                disabled={busy}
              >
                <Check size={16} />
                确认计划
              </button>
            </>
          )}
          {(project.status === "ready" || project.status === "waiting_plan_confirm") && (
            <button
              className="primary-button"
              onClick={() => mutate(() => request<Project>(`/projects/${project.id}/run`, { method: "POST" }))}
              disabled={busy || project.status === "waiting_plan_confirm"}
            >
              <Play size={16} />
              开始执行
            </button>
          )}
          {canSavePack && (
            <button className="primary-button" onClick={savePack} disabled={busy}>
              <Archive size={16} />
              保存为场景包
            </button>
          )}
        </div>
      </aside>

      <section className="timeline-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Execution</p>
            <h2>{project.title}</h2>
          </div>
          <span className="muted">{project.goal}</span>
        </div>

        {waitingStep && (
          <div className="confirm-card">
            <div>
              <p className="eyebrow">需要确认</p>
              <h3>{waitingStep.title}</h3>
              <p>
                即将调用 {toolLabel(waitingStep.toolType)}。确认后 Agent 会继续执行，并把结果写入项目历史。
              </p>
            </div>
            <button
              className="primary-button"
              onClick={() =>
                mutate(() =>
                  request<Project>(`/projects/${project.id}/steps/${waitingStep.id}/confirm`, { method: "POST" })
                )
              }
              disabled={busy}
            >
              <Check size={16} />
              确认继续
            </button>
          </div>
        )}

        <div className="timeline">
          {project.logs.length === 0 && <p className="muted">执行日志会显示在这里。</p>}
          {project.logs.map((log) => (
            <div className="log-item" key={log.id}>
              <div className="log-dot" />
              <div>
                <span>{new Date(log.createdAt).toLocaleTimeString()}</span>
                <p>{log.message}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="context-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Context</p>
            <h2>产出与工具</h2>
          </div>
        </div>

        <div className="output-list">
          {project.steps
            .filter((step) => step.output)
            .map((step) => (
              <article className="output-card" key={step.id}>
                <div className="card-row">
                  <strong>{step.title}</strong>
                  <span>{toolLabel(step.toolType)}</span>
                </div>
                <pre>{step.output}</pre>
              </article>
            ))}
          {!project.steps.some((step) => step.output) && (
            <div className="empty-mini">
              <FileText size={22} />
              <span>步骤完成后会出现结构化产出。</span>
            </div>
          )}
        </div>
      </aside>
    </section>
  );
}

function ScenarioPackView({
  packs,
  onRun,
  onError
}: {
  packs: ScenarioPack[];
  onRun: (project: Project) => void;
  onError: (message: string) => void;
}) {
  const { busy, run } = useAsyncAction();

  if (!packs.length) {
    return <EmptyState title="还没有场景包" action="先完成项目并保存" />;
  }

  const runPack = async (pack: ScenarioPack) => {
    try {
      const project = await run(() =>
        request<Project>(`/scenario-packs/${pack.id}/run`, {
          method: "POST",
          body: JSON.stringify({
            goal: "复用场景包，为新的跨境品牌生成 Google Ads 优化方案",
            title: pack.name.replace(/场景包$/, "复用项目")
          })
        })
      );
      onRun(project);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "运行场景包失败");
    }
  };

  return (
    <section className="content-grid">
      {packs.map((pack) => (
        <article className="project-card" key={pack.id}>
          <div className="card-row">
            <Archive size={18} />
            <span className="muted">{new Date(pack.createdAt).toLocaleString()}</span>
          </div>
          <h2>{pack.name}</h2>
          <p>{pack.description}</p>
          <div className="metrics">
            <span>{pack.stepsTemplate.length} 个步骤</span>
            <span>{pack.tools.length} 个工具</span>
          </div>
          <button className="primary-button" onClick={() => runPack(pack)} disabled={busy}>
            再次运行
            <Play size={16} />
          </button>
        </article>
      ))}
    </section>
  );
}

function ToolsView({
  tools,
  onToggle,
  onError
}: {
  tools: ToolAsset[];
  onToggle: (tool: ToolAsset) => void;
  onError: (message: string) => void;
}) {
  const { busy, run } = useAsyncAction();

  const toggle = async (tool: ToolAsset) => {
    try {
      const updated = await run(() =>
        request<ToolAsset>(`/tools/${tool.id}`, {
          method: "PATCH",
          body: JSON.stringify({ enabled: !tool.enabled })
        })
      );
      onToggle(updated);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "更新工具失败");
    }
  };

  return (
    <section className="content-grid tools-grid">
      {tools.map((tool) => (
        <article className="project-card" key={tool.id}>
          <div className="tool-icon">
            {tool.type === "mock_search" && <Search size={22} />}
            {tool.type === "mock_analysis" && <Settings2 size={22} />}
            {tool.type === "mock_document" && <FileText size={22} />}
            {tool.type === "llm_generate" && <Sparkles size={22} />}
          </div>
          <h2>{tool.name}</h2>
          <p>{tool.description}</p>
          <div className="card-row">
            <span className={tool.enabled ? "status completed" : "status failed"}>{tool.enabled ? "已启用" : "已停用"}</span>
            <button className="secondary-button" onClick={() => toggle(tool)} disabled={busy}>
              {tool.enabled ? "停用" : "启用"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

function EmptyState({ title, action, onClick }: { title: string; action?: string; onClick?: () => void }) {
  return (
    <div className="empty-state">
      <Clock3 size={34} />
      <h2>{title}</h2>
      {action && onClick && (
        <button className="primary-button" onClick={onClick}>
          {action}
        </button>
      )}
      {action && !onClick && <p>{action}</p>}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
