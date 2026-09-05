import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot, Me, ModelCatalogEntry, ModelCredential } from "@rakazo/contracts";
import { normalizeCreateBotProfile } from "@rakazo/contracts";
import {
  BotAvatar,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  NativeSelect,
  NativeSelectOption,
  Textarea,
} from "@rakazo/ui-web";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  GitBranch,
  ListChecks,
  LoaderCircle,
  Play,
  Plus,
  Save,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  type AgentTreeNode,
  buildAgentTree,
  buildCoordinatorInstructions,
  buildGoalPrompt,
  buildPlanPrompt,
  descendantBots,
  extractGoalPlan,
} from "../lib/agent-tree";
import { rpc } from "../lib/rpc";

type ModelOption = {
  key: string;
  provider: string;
  modelId: string;
  label: string;
};

type AgentTreeOverlayProps = {
  bots: Bot[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOpenBot: (botId: string) => void;
  onRunGoal: (botId: string, prompt: string) => Promise<void>;
};

export function AgentTreeOverlay({
  bots,
  onClose,
  onRefresh,
  onOpenBot,
  onRunGoal,
}: AgentTreeOverlayProps) {
  const { t } = useLingui();
  const [catalog, setCatalog] = useState<ModelCatalogEntry[]>([]);
  const [credentials, setCredentials] = useState<ModelCredential[]>([]);
  const [me, setMe] = useState<Me | null>(null);
  const [selectedRootId, setSelectedRootId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [goal, setGoal] = useState("");
  const [plan, setPlan] = useState("");
  const [newGoalOpen, setNewGoalOpen] = useState(bots.length === 0);
  const [newGoalName, setNewGoalName] = useState("Mission lead");
  const [newGoalText, setNewGoalText] = useState("");
  const [newGoalPlan, setNewGoalPlan] = useState("");
  const [newGoalModelKey, setNewGoalModelKey] = useState("");
  const [agentName, setAgentName] = useState("");
  const [agentRole, setAgentRole] = useState("");
  const [agentTask, setAgentTask] = useState("");
  const [agentModelKey, setAgentModelKey] = useState("");
  const [busy, setBusy] = useState<"goal" | "agent" | "save" | "plan" | "run" | null>(null);
  const [savingNodeId, setSavingNodeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const trees = useMemo(() => buildAgentTree(bots), [bots]);
  const roots = useMemo(() => trees.map((tree) => tree.bot), [trees]);
  const selectedTree = trees.find((tree) => tree.bot.id === selectedRootId) ?? trees[0];
  const selectedRoot = selectedTree?.bot;
  const specialists = selectedTree ? descendantBots(selectedTree) : [];
  const focusedNode =
    (focusedNodeId && bots.find((bot) => bot.id === focusedNodeId)) || selectedRoot;
  const treeBots = selectedRoot ? [selectedRoot, ...specialists] : [];
  const activeCount = treeBots.filter((bot) =>
    ["running", "queued", "leased"].includes(bot.status),
  ).length;
  const completedCount = treeBots.filter((bot) => bot.status === "completed").length;

  const modelOptions = useMemo(
    () => buildModelOptions(catalog, credentials, me),
    [catalog, credentials, me],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all([rpc.models.list(), rpc.models.credentials(), rpc.me()])
      .then(([nextCatalog, nextCredentials, nextMe]) => {
        if (cancelled) return;
        setCatalog(nextCatalog);
        setCredentials(nextCredentials);
        setMe(nextMe);
      })
      .catch(() => {
        if (!cancelled) setCatalog([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedRootId || !roots.some((root) => root.id === selectedRootId)) {
      setSelectedRootId(roots[0]?.id ?? null);
    }
  }, [roots, selectedRootId]);

  useEffect(() => {
    if (!selectedRoot) {
      setNewGoalOpen(true);
      setGoal("");
      setPlan("");
      setFocusedNodeId(null);
      return;
    }
    setNewGoalOpen(false);
    setGoal(selectedRoot.description);
    setPlan(extractGoalPlan(selectedRoot.instructions));
    setFocusedNodeId(selectedRoot.id);
  }, [selectedRoot?.id]);

  function clearFeedback() {
    setError(null);
    setNotice(null);
  }

  async function saveGoal() {
    if (!selectedRoot || !goal.trim() || busy) return;
    clearFeedback();
    setBusy("save");
    try {
      await rpc.bots.update({
        botId: selectedRoot.id,
        description: goal.trim(),
        instructions: buildCoordinatorInstructions(goal, plan),
      });
      await onRefresh();
      setNotice(t`Goal saved.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Could not save the goal`);
    } finally {
      setBusy(null);
    }
  }

  async function createGoal() {
    if (!newGoalName.trim() || !newGoalText.trim() || busy) return;
    clearFeedback();
    setBusy("goal");
    try {
      const profile = normalizeCreateBotProfile({
        name: newGoalName,
        title: "Goal coordinator",
        description: newGoalText,
      });
      const selectedModel = parseModelOptionKey(newGoalModelKey);
      const created = await rpc.bots.create({
        ...profile,
        instructions: buildCoordinatorInstructions(newGoalText, newGoalPlan),
        notifyOnFinish: true,
        computerMode: "team",
        ...(selectedModel
          ? { modelProvider: selectedModel.provider, modelId: selectedModel.modelId }
          : {}),
      });
      await onRefresh();
      setSelectedRootId(created.id);
      setFocusedNodeId(created.id);
      setGoal(newGoalText.trim());
      setPlan(newGoalPlan.trim());
      setNewGoalOpen(false);
      setNewGoalText("");
      setNewGoalPlan("");
      setNotice(t`Goal created. Add specialists, then run it.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Could not create the goal`);
    } finally {
      setBusy(null);
    }
  }

  async function createAgent() {
    if (!focusedNode || !agentName.trim() || !agentTask.trim() || busy) return;
    clearFeedback();
    setBusy("agent");
    try {
      const profile = normalizeCreateBotProfile({
        name: agentName,
        title: agentRole || "Specialist",
        description: agentTask,
      });
      const selectedModel = parseModelOptionKey(agentModelKey);
      const created = await rpc.bots.create({
        ...profile,
        notifyOnFinish: true,
        computerMode: "team",
        parentBotId: focusedNode.id,
        ...(selectedModel
          ? { modelProvider: selectedModel.provider, modelId: selectedModel.modelId }
          : {}),
      });
      await onRefresh();
      setFocusedNodeId(created.id);
      setAgentName("");
      setAgentRole("");
      setAgentTask("");
      setAgentModelKey("");
      setNotice(t`Agent added under ${focusedNode.name}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Could not add the agent`);
    } finally {
      setBusy(null);
    }
  }

  async function updateModel(bot: Bot, key: string) {
    if (savingNodeId) return;
    clearFeedback();
    setSavingNodeId(bot.id);
    try {
      const selectedModel = parseModelOptionKey(key);
      await rpc.bots.update({
        botId: bot.id,
        modelProvider: selectedModel?.provider ?? null,
        modelId: selectedModel?.modelId ?? null,
      });
      await onRefresh();
      setNotice(t`Model updated for ${bot.name}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Could not update the model`);
    } finally {
      setSavingNodeId(null);
    }
  }

  async function runGoal() {
    if (!selectedRoot || !goal.trim() || busy) return;
    clearFeedback();
    setBusy("run");
    try {
      await onRunGoal(
        selectedRoot.id,
        buildGoalPrompt(goal, selectedRoot, specialists, { mode: "execute", plan }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Could not start the goal`);
      setBusy(null);
    }
  }

  async function draftPlan() {
    if (!selectedRoot || !goal.trim() || busy) return;
    clearFeedback();
    setBusy("plan");
    try {
      await onRunGoal(selectedRoot.id, buildPlanPrompt(goal, selectedRoot, specialists, plan));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Could not draft the plan`);
      setBusy(null);
    }
  }

  const dialogTitle = selectedRoot ? t`Agent tree` : t`Create a goal`;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[min(92vh,860px)] max-w-[min(1120px,calc(100vw-2rem))] flex-col overflow-hidden p-0"
      >
        <DialogHeader className="flex-row items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div className="min-w-0">
            <DialogTitle className="flex items-center gap-2 text-xl text-foreground">
              <GitBranch size={19} strokeWidth={1.8} aria-hidden="true" />
              {dialogTitle}
            </DialogTitle>
            <DialogDescription className="mt-1 text-[13.5px]">
              <Trans>Coordinate a goal across persistent agents.</Trans>
            </DialogDescription>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label={t`Close`} onClick={onClose}>
            <X size={17} strokeWidth={1.8} />
          </Button>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-6 py-3">
            <label
              htmlFor="agent-tree-goal-select"
              className="flex min-w-[220px] flex-1 items-center gap-2 text-[13px] text-muted-foreground"
            >
              <span className="shrink-0">
                <Trans>Goal</Trans>
              </span>
              <NativeSelect
                id="agent-tree-goal-select"
                value={selectedRoot?.id ?? ""}
                onChange={(event) => {
                  setSelectedRootId(event.target.value || null);
                  clearFeedback();
                }}
                aria-label={t`Select goal`}
                className="min-w-0 flex-1"
              >
                <NativeSelectOption value="">
                  {roots.length ? t`Select coordinator` : t`No goals yet`}
                </NativeSelectOption>
                {roots.map((root) => (
                  <NativeSelectOption key={root.id} value={root.id}>
                    {root.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <Button
              variant={newGoalOpen ? "secondary" : "outline"}
              size="sm"
              onClick={() => {
                setNewGoalOpen(true);
                clearFeedback();
              }}
            >
              <Plus size={15} strokeWidth={1.8} />
              <Trans>New goal</Trans>
            </Button>
            {selectedRoot ? (
              <div className="flex items-center gap-3 text-[12.5px] text-muted-foreground">
                <span>
                  <strong className="font-medium text-foreground">{treeBots.length}</strong>{" "}
                  <Trans>agents</Trans>
                </span>
                <span>
                  <strong className="font-medium text-foreground">{activeCount}</strong>{" "}
                  <Trans>active</Trans>
                </span>
                {completedCount ? (
                  <span>
                    <strong className="font-medium text-foreground">{completedCount}</strong>{" "}
                    <Trans>complete</Trans>
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          {error ? (
            <div
              role="alert"
              className="border-b border-destructive/20 bg-destructive/5 px-6 py-2.5 text-[13px] text-destructive"
            >
              {error}
            </div>
          ) : null}
          {notice ? (
            <div
              role="status"
              className="flex items-center gap-2 border-b border-border bg-muted/40 px-6 py-2.5 text-[13px] text-muted-foreground"
            >
              <Check size={14} strokeWidth={2} aria-hidden="true" />
              {notice}
            </div>
          ) : null}

          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="rk-scroll min-h-0 overflow-y-auto px-6 py-5">
              {selectedRoot ? (
                <>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <label
                      htmlFor="agent-tree-goal-text"
                      className="block text-[13px] text-muted-foreground"
                    >
                      <Trans>What should this team accomplish?</Trans>
                      <Textarea
                        id="agent-tree-goal-text"
                        value={goal}
                        onChange={(event) => {
                          setGoal(event.target.value);
                          clearFeedback();
                        }}
                        rows={3}
                        maxLength={4000}
                        placeholder={t`Describe the outcome, constraints, and definition of done.`}
                        className="mt-2 resize-y bg-background text-[14px] text-foreground"
                      />
                    </label>
                    <label
                      htmlFor="agent-tree-plan-text"
                      className="mt-3 block text-[13px] text-muted-foreground"
                    >
                      <span className="flex items-center gap-1.5">
                        <ListChecks size={14} strokeWidth={1.8} aria-hidden="true" />
                        <Trans>Plan milestones</Trans>
                      </span>
                      <Textarea
                        id="agent-tree-plan-text"
                        value={plan}
                        onChange={(event) => {
                          setPlan(event.target.value);
                          clearFeedback();
                        }}
                        rows={4}
                        maxLength={4000}
                        placeholder={t`One milestone per line. Include owners or dependencies when known.`}
                        className="mt-2 resize-y bg-background text-[14px] text-foreground"
                      />
                    </label>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <label
                        htmlFor={`agent-tree-coordinator-model-${selectedRoot.id}`}
                        className="flex min-w-[220px] flex-1 items-center gap-2 text-[13px] text-muted-foreground"
                      >
                        <span className="shrink-0">
                          <Trans>Coordinator model</Trans>
                        </span>
                        <AgentModelSelect
                          id={`agent-tree-coordinator-model-${selectedRoot.id}`}
                          bot={selectedRoot}
                          options={modelOptions}
                          saving={savingNodeId === selectedRoot.id}
                          onChange={(key) => void updateModel(selectedRoot, key)}
                        />
                      </label>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy !== null || !goal.trim()}
                          onClick={() => void saveGoal()}
                        >
                          {busy === "save" ? (
                            <LoaderCircle size={15} className="animate-spin" />
                          ) : (
                            <Save size={15} strokeWidth={1.8} />
                          )}
                          <Trans>Save goal</Trans>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy !== null || !goal.trim()}
                          onClick={() => void draftPlan()}
                        >
                          {busy === "plan" ? (
                            <LoaderCircle size={15} className="animate-spin" />
                          ) : (
                            <ListChecks size={15} strokeWidth={1.8} />
                          )}
                          <Trans>Draft plan</Trans>
                        </Button>
                        <Button
                          size="sm"
                          disabled={busy !== null || !goal.trim()}
                          onClick={() => void runGoal()}
                        >
                          {busy === "run" ? (
                            <LoaderCircle size={15} className="animate-spin" />
                          ) : (
                            <Play size={15} fill="currentColor" strokeWidth={1.8} />
                          )}
                          <Trans>Run goal</Trans>
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-[14px] font-medium text-foreground">
                        <Trans>Agent tree</Trans>
                      </h3>
                      <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                        <Trans>Select a node to add the next specialist beneath it.</Trans>
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFocusedNodeId(selectedRoot.id);
                        setNewGoalOpen(false);
                      }}
                    >
                      <Plus size={15} strokeWidth={1.8} />
                      <Trans>Add agent</Trans>
                    </Button>
                  </div>
                  <div className="mt-3 space-y-2">
                    {selectedTree ? (
                      renderTreeNode(selectedTree, {
                        focusedNodeId,
                        modelOptions,
                        savingNodeId,
                        onFocus: (id) => {
                          setFocusedNodeId(id);
                          setNewGoalOpen(false);
                        },
                        onOpenBot,
                        onModelChange: (bot, key) => void updateModel(bot, key),
                      })
                    ) : (
                      <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[13px] text-muted-foreground">
                        <Trans>Create a goal to start an agent tree.</Trans>
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="grid min-h-[360px] place-items-center rounded-xl border border-dashed border-border px-8 text-center">
                  <div className="max-w-sm">
                    <GitBranch
                      className="mx-auto text-muted-foreground"
                      size={30}
                      strokeWidth={1.5}
                    />
                    <h3 className="mt-3 text-[16px] font-medium text-foreground">
                      <Trans>Start with a goal</Trans>
                    </h3>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                      <Trans>
                        Create a coordinator, then add the agents that should own each stage.
                      </Trans>
                    </p>
                  </div>
                </div>
              )}
            </section>

            <aside className="rk-scroll min-h-0 overflow-y-auto border-t border-border bg-muted/20 px-6 py-5 lg:border-s lg:border-t-0">
              {newGoalOpen || !selectedRoot ? (
                <NewGoalForm
                  name={newGoalName}
                  goal={newGoalText}
                  plan={newGoalPlan}
                  modelKey={newGoalModelKey}
                  options={modelOptions}
                  busy={busy === "goal"}
                  onNameChange={setNewGoalName}
                  onGoalChange={setNewGoalText}
                  onPlanChange={setNewGoalPlan}
                  onModelChange={setNewGoalModelKey}
                  onSubmit={() => void createGoal()}
                />
              ) : (
                <AddAgentForm
                  parent={focusedNode ?? selectedRoot}
                  name={agentName}
                  role={agentRole}
                  task={agentTask}
                  modelKey={agentModelKey}
                  options={modelOptions}
                  busy={busy === "agent"}
                  onNameChange={setAgentName}
                  onRoleChange={setAgentRole}
                  onTaskChange={setAgentTask}
                  onModelChange={setAgentModelKey}
                  onSubmit={() => void createAgent()}
                />
              )}
            </aside>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NewGoalForm({
  name,
  goal,
  plan,
  modelKey,
  options,
  busy,
  onNameChange,
  onGoalChange,
  onPlanChange,
  onModelChange,
  onSubmit,
}: {
  name: string;
  goal: string;
  plan: string;
  modelKey: string;
  options: ModelOption[];
  busy: boolean;
  onNameChange: (value: string) => void;
  onGoalChange: (value: string) => void;
  onPlanChange: (value: string) => void;
  onModelChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const { t } = useLingui();
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div>
        <h3 className="text-[15px] font-medium text-foreground">
          <Trans>New goal</Trans>
        </h3>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          <Trans>The coordinator will own the outcome and direct its child agents.</Trans>
        </p>
      </div>
      <label htmlFor="agent-tree-new-goal-name" className="block text-[13px] text-muted-foreground">
        <Trans>Coordinator name</Trans>
        <Input
          id="agent-tree-new-goal-name"
          value={name}
          maxLength={80}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder={t`Mission lead`}
          className="mt-2 bg-background text-foreground"
        />
      </label>
      <label htmlFor="agent-tree-new-goal-text" className="block text-[13px] text-muted-foreground">
        <Trans>Goal</Trans>
        <Textarea
          id="agent-tree-new-goal-text"
          value={goal}
          maxLength={4000}
          rows={6}
          onChange={(event) => onGoalChange(event.target.value)}
          placeholder={t`What outcome should the team deliver?`}
          className="mt-2 resize-y bg-background text-[14px] text-foreground"
        />
      </label>
      <label htmlFor="agent-tree-new-plan-text" className="block text-[13px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <ListChecks size={14} strokeWidth={1.8} aria-hidden="true" />
          <Trans>Plan milestones</Trans>
        </span>
        <Textarea
          id="agent-tree-new-plan-text"
          value={plan}
          maxLength={4000}
          rows={5}
          onChange={(event) => onPlanChange(event.target.value)}
          placeholder={t`Optional milestones, one per line.`}
          className="mt-2 resize-y bg-background text-[14px] text-foreground"
        />
      </label>
      <label htmlFor="agent-tree-new-model" className="block text-[13px] text-muted-foreground">
        <Trans>Coordinator model</Trans>
        <AgentModelSelect
          id="agent-tree-new-model"
          value={modelKey}
          options={options}
          onChange={onModelChange}
          className="mt-2 w-full"
        />
      </label>
      <Button type="submit" disabled={busy || !name.trim() || !goal.trim()} className="w-full">
        {busy ? <LoaderCircle size={15} className="animate-spin" /> : <GitBranch size={15} />}
        {busy ? <Trans>Creating…</Trans> : <Trans>Create goal</Trans>}
      </Button>
    </form>
  );
}

function AddAgentForm({
  parent,
  name,
  role,
  task,
  modelKey,
  options,
  busy,
  onNameChange,
  onRoleChange,
  onTaskChange,
  onModelChange,
  onSubmit,
}: {
  parent: Bot;
  name: string;
  role: string;
  task: string;
  modelKey: string;
  options: ModelOption[];
  busy: boolean;
  onNameChange: (value: string) => void;
  onRoleChange: (value: string) => void;
  onTaskChange: (value: string) => void;
  onModelChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const { t } = useLingui();
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div>
        <h3 className="text-[15px] font-medium text-foreground">
          <Trans>Add an agent</Trans>
        </h3>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          <Trans>This agent will report its result to the parent when asked.</Trans>
        </p>
      </div>
      <div className="rounded-lg border border-border bg-background px-3 py-2.5">
        <div className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground/80">
          <Trans>Parent</Trans>
        </div>
        <div className="mt-1 flex items-center gap-2 text-[13.5px] text-foreground">
          <BotAvatar color={parent.color} identity={parent.id} size={22} status={parent.status} />
          <span className="truncate">{parent.name}</span>
        </div>
      </div>
      <label htmlFor="agent-tree-agent-name" className="block text-[13px] text-muted-foreground">
        <Trans>Agent name</Trans>
        <Input
          id="agent-tree-agent-name"
          value={name}
          maxLength={80}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder={t`Researcher`}
          className="mt-2 bg-background text-foreground"
        />
      </label>
      <label htmlFor="agent-tree-agent-role" className="block text-[13px] text-muted-foreground">
        <Trans>Role</Trans>
        <Input
          id="agent-tree-agent-role"
          value={role}
          maxLength={500}
          onChange={(event) => onRoleChange(event.target.value)}
          placeholder={t`Research, build, review…`}
          className="mt-2 bg-background text-foreground"
        />
      </label>
      <label htmlFor="agent-tree-agent-task" className="block text-[13px] text-muted-foreground">
        <Trans>Sub-goal</Trans>
        <Textarea
          id="agent-tree-agent-task"
          value={task}
          maxLength={4000}
          rows={5}
          onChange={(event) => onTaskChange(event.target.value)}
          placeholder={t`What should this agent own?`}
          className="mt-2 resize-y bg-background text-[14px] text-foreground"
        />
      </label>
      <label htmlFor="agent-tree-agent-model" className="block text-[13px] text-muted-foreground">
        <Trans>Model</Trans>
        <AgentModelSelect
          id="agent-tree-agent-model"
          value={modelKey}
          options={options}
          onChange={onModelChange}
          className="mt-2 w-full"
        />
      </label>
      <Button type="submit" disabled={busy || !name.trim() || !task.trim()} className="w-full">
        {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}
        {busy ? <Trans>Adding…</Trans> : <Trans>Add agent</Trans>}
      </Button>
    </form>
  );
}

function AgentModelSelect({
  bot,
  id,
  value,
  options,
  saving = false,
  onChange,
  className,
}: {
  bot?: Bot;
  id?: string;
  value?: string;
  options: ModelOption[];
  saving?: boolean;
  onChange: (value: string) => void;
  className?: string;
}) {
  const { t } = useLingui();
  const selected = value ?? (bot ? modelOptionKey(bot.modelProvider, bot.modelId) : "");
  return (
    <NativeSelect
      id={id}
      value={selected}
      onChange={(event) => onChange(event.target.value)}
      disabled={saving}
      aria-label={bot ? t`Model for ${bot.name}` : t`Model`}
      className={className ?? "min-w-0 flex-1"}
    >
      <NativeSelectOption value="">
        {bot?.parentBotId ? t`Space default (inherited at creation)` : t`Space default`}
      </NativeSelectOption>
      {selected && !options.some((option) => option.key === selected) ? (
        <NativeSelectOption value={selected}>
          {selected.split("::").slice(1).join("::")}
        </NativeSelectOption>
      ) : null}
      {options.map((option) => (
        <NativeSelectOption key={option.key} value={option.key}>
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

function renderTreeNode(
  node: AgentTreeNode,
  options: {
    focusedNodeId: string | null;
    modelOptions: ModelOption[];
    savingNodeId: string | null;
    onFocus: (id: string) => void;
    onOpenBot: (id: string) => void;
    onModelChange: (bot: Bot, key: string) => void;
  },
): ReactNode {
  const { bot } = node;
  const focused = options.focusedNodeId === bot.id;
  return (
    <div key={bot.id}>
      <div
        className={`rounded-xl border p-3 transition-colors ${
          focused ? "border-foreground/35 bg-card shadow-sm" : "border-border bg-background"
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            aria-label={`Select ${bot.name}`}
            onClick={() => options.onFocus(bot.id)}
            className="mt-0.5 shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BotAvatar color={bot.color} identity={bot.id} size={34} status={bot.status} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => options.onFocus(bot.id)}
                className="truncate text-start text-[14px] font-medium text-foreground hover:underline"
              >
                {bot.name}
              </button>
              <StatusPill status={bot.status} />
            </div>
            <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
              {bot.title || <Trans>Agent</Trans>}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              title="Open chat"
              aria-label="Open chat"
              onClick={() => options.onOpenBot(bot.id)}
            >
              <ArrowUpRight size={15} strokeWidth={1.8} />
            </Button>
            <ChevronRight
              size={15}
              strokeWidth={1.8}
              className={focused ? "text-foreground" : "text-muted-foreground/50"}
              aria-hidden="true"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
          <AgentModelSelect
            bot={bot}
            options={options.modelOptions}
            saving={options.savingNodeId === bot.id}
            onChange={(key) => options.onModelChange(bot, key)}
            className="min-w-[190px] flex-1"
          />
          <span className="text-[11.5px] text-muted-foreground/80">
            {bot.description || <Trans>No sub-goal set</Trans>}
          </span>
        </div>
      </div>
      {node.children.length ? (
        <div className="ms-5 mt-2 space-y-2 border-s border-border/70 ps-4">
          {node.children.map((child) => renderTreeNode(child, options))}
        </div>
      ) : null}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const label = status === "idle" ? "Ready" : status;
  const className = ["running", "queued", "leased"].includes(status)
    ? "bg-primary/10 text-foreground"
    : status === "failed"
      ? "bg-destructive/10 text-destructive"
      : status === "completed"
        ? "bg-success/10 text-success"
        : "bg-muted text-muted-foreground";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] capitalize ${className}`}>{label}</span>
  );
}

function buildModelOptions(
  catalog: ModelCatalogEntry[],
  credentials: ModelCredential[],
  me: Me | null,
): ModelOption[] {
  const options: ModelOption[] = [];
  const seen = new Set<string>();
  const add = (provider: string, modelId: string, label: string) => {
    const key = modelOptionKey(provider, modelId);
    if (!provider || !modelId || seen.has(key)) return;
    seen.add(key);
    options.push({ key, provider, modelId, label });
  };

  for (const credential of credentials) {
    const providerModels = catalog.filter(
      (entry) => entry.provider === credential.provider && !entry.placeholder,
    );
    const credentialInCatalog = Boolean(
      credential.modelId && providerModels.some((entry) => entry.id === credential.modelId),
    );
    if (credential.modelId && !credentialInCatalog) {
      add(credential.provider, credential.modelId, `${credential.label} · ${credential.modelId}`);
      continue;
    }
    for (const entry of providerModels) {
      add(entry.provider, entry.id, `${entry.providerName ?? entry.provider} · ${entry.label}`);
    }
  }

  if (me?.defaultProvider && me.defaultModel) {
    const entry = catalog.find(
      (candidate) => candidate.provider === me.defaultProvider && candidate.id === me.defaultModel,
    );
    add(
      me.defaultProvider,
      me.defaultModel,
      entry
        ? `${entry.providerName ?? entry.provider} · ${entry.label}`
        : `${me.defaultProvider} · ${me.defaultModel}`,
    );
  }
  return options;
}

function modelOptionKey(provider: string | null | undefined, modelId: string | null | undefined) {
  return provider && modelId ? `${provider}::${modelId}` : "";
}

function parseModelOptionKey(key: string) {
  const separator = key.indexOf("::");
  if (separator <= 0) return null;
  const provider = key.slice(0, separator);
  const modelId = key.slice(separator + 2);
  return provider && modelId ? { provider, modelId } : null;
}
