import React, { useState, useEffect, useCallback } from "react";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../hooks/use-toast";
import { getTerm } from "../../utils/institutionConfig";
import {
  fetchHODMCQMetadata,
  fetchHODMCQTests,
  createHODMCQTest,
  fetchHODMCQTestDetail,
  updateHODMCQTest,
  updateHODMCQTestStatus,
  deleteHODMCQTest,
  fetchHODMCQTestResults,
  fetchHODMCQAttemptDetail,
} from "../../utils/mcq_api";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Badge } from "../ui/badge";
import { Switch } from "../ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Skeleton, SkeletonList } from "../ui/skeleton";
import { MCQQuestionBreakdown } from "../common/MCQQuestionBreakdown";
import { MCQMonitoringLogs } from "../common/MCQMonitoringLogs";
import {
  Plus,
  ClipboardCheck,
  Building2,
  Search,
  Eye,
  Trash2,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Users,
  Award,
  Loader2,
  Pencil,
} from "lucide-react";

interface QuestionDraft {
  id?: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: "A" | "B" | "C" | "D";
  explanation: string;
}

const emptyQuestion = (): QuestionDraft => ({
  question_text: "",
  option_a: "",
  option_b: "",
  option_c: "",
  option_d: "",
  correct_option: "A",
  explanation: "",
});

const HODMCQTests: React.FC = () => {
  const { theme } = useTheme();
  const { toast } = useToast();
  const semTerm = getTerm("semester") || "Semester";

  const [activeTab, setActiveTab] = useState<"history" | "create" | "results">("history");

  // Progressive Metadata + per-branch & per-semester cache
  const [batches, setBatches] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [semesters, setSemesters] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const branchCacheRef = React.useRef<Record<string, any[]>>({});
  const semCacheRef = React.useRef<Record<string, { sections: any[]; subjects: any[] }>>({});
  const skipNextBranchFetchRef = React.useRef(false);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingSemesters, setLoadingSemesters] = useState(false);
  const [loadingSemDetails, setLoadingSemDetails] = useState(false);
  const [openHistoryBranch, setOpenHistoryBranch] = useState(false);
  const [openHistorySem, setOpenHistorySem] = useState(false);
  const [openCreateSem, setOpenCreateSem] = useState(false);
  const [openCreateSubject, setOpenCreateSubject] = useState(false);
  const [openCreateSection, setOpenCreateSection] = useState(false);
  const pendingOpenRef = React.useRef<"history_sem" | "create_sem" | "create_subject" | null>(null);

  // History list & filters
  const [tests, setTests] = useState<any[]>([]);
  const [loadingTests, setLoadingTests] = useState(true);
  const [filterBatch, setFilterBatch] = useState("all");
  const [filterBranch, setFilterBranch] = useState("all");
  const [filterSem, setFilterSem] = useState("all");
  const [filterSubject, setFilterSubject] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPattern, setFilterPattern] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [pagination, setPagination] = useState<any>(null);

  // Create test form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [examPattern, setExamPattern] = useState<"neet" | "jee" | "custom">("neet");
  const [selectedSem, setSelectedSem] = useState("");
  const [selectedSection, setSelectedSection] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [questionCount, setQuestionCount] = useState("5");
  const [marksPerQ, setMarksPerQ] = useState("4");
  const [negativeMarks, setNegativeMarks] = useState("1");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [enableMonitoring, setEnableMonitoring] = useState(true);
  const [requireFullscreen, setRequireFullscreen] = useState(true);
  const [maxTabSwitches, setMaxTabSwitches] = useState("3");
  const [autoSubmitOnViolation, setAutoSubmitOnViolation] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [showResultsImmediately, setShowResultsImmediately] = useState(true);
  const [questions, setQuestions] = useState<QuestionDraft[]>(() => Array.from({ length: 5 }, emptyQuestion));
  const [submittingTest, setSubmittingTest] = useState(false);
  const [editingTestId, setEditingTestId] = useState<number | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);

  // Results view state
  const [selectedTest, setSelectedTest] = useState<any>(null);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [resPage, setResPage] = useState(1);
  const [resPagination, setResPagination] = useState<any>(null);
  const [resSearch, setResSearch] = useState("");
  const [debouncedResSearch, setDebouncedResSearch] = useState("");
  const [resStatus, setResStatus] = useState("all");
  const [resSection, setResSection] = useState("all");
  const [resBatch, setResBatch] = useState("all");
  const [resWindowMode, setResWindowMode] = useState("all");

  // Student drill-down modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<any>(null);

  // Action confirmation dialog (Delete / Publish / Close / Edit)
  const [confirmAction, setConfirmAction] = useState<{
    type: "delete" | "publish" | "close" | "edit";
    test: any;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Step 1: Load batches + branches (and semesters in 1 call if HOD has a single branch)
  useEffect(() => {
    (async () => {
      setLoadingMeta(true);
      try {
        const res = await fetchHODMCQMetadata();
        if (res.success) {
          setBatches(res.batches || []);
          const branchList = res.branches || [];
          setBranches(branchList);
          if (res.semesters?.length) {
            setSemesters(res.semesters);
          }
          if (branchList.length === 1) {
            const bId = String(branchList[0].id);
            if (res.semesters?.length) {
              branchCacheRef.current[bId] = res.semesters;
              skipNextBranchFetchRef.current = true;
            }
            setSelectedBranch(bId);
            setFilterBranch(bId);
          }
        }
      } catch {
        toast({ variant: "destructive", title: "Error", description: "Failed to load academic metadata." });
      } finally {
        setLoadingMeta(false);
      }
    })();
  }, []);

  // Active branch for progressive semester loading (Create/Edit uses selectedBranch; History uses filterBranch)
  const activeBranchId =
    activeTab === "create"
      ? selectedBranch
      : filterBranch !== "all"
        ? filterBranch
        : selectedBranch;

  // Step 2: Load & cache semesters when activeBranchId changes
  useEffect(() => {
    if (!activeBranchId) {
      setSemesters([]);
      return;
    }
    if (skipNextBranchFetchRef.current) {
      skipNextBranchFetchRef.current = false;
      return;
    }
    const cachedSems = branchCacheRef.current[activeBranchId];
    if (cachedSems) {
      setSemesters(cachedSems);
      if (pendingOpenRef.current === "history_sem") {
        pendingOpenRef.current = null;
        setTimeout(() => setOpenHistorySem(true), 60);
      } else if (pendingOpenRef.current === "create_sem") {
        pendingOpenRef.current = null;
        setTimeout(() => setOpenCreateSem(true), 60);
      }
      return;
    }
    (async () => {
      setLoadingSemesters(true);
      try {
        const res = await fetchHODMCQMetadata({ branch_id: activeBranchId });
        if (res.success) {
          const sems = res.semesters || [];
          branchCacheRef.current[activeBranchId] = sems;
          setSemesters(sems);
          if (pendingOpenRef.current === "history_sem") {
            pendingOpenRef.current = null;
            setTimeout(() => setOpenHistorySem(true), 60);
          } else if (pendingOpenRef.current === "create_sem") {
            pendingOpenRef.current = null;
            setTimeout(() => setOpenCreateSem(true), 60);
          }
        }
      } catch {
        toast({ variant: "destructive", title: "Error", description: `Failed to load ${semTerm.toLowerCase()}s.` });
      } finally {
        setLoadingSemesters(false);
      }
    })();
  }, [activeBranchId]);

  // Step 3: Progressively load & cache sections + subjects for the active semester only
  const activeSemesterId =
    activeTab === "create"
      ? selectedSem
      : activeTab === "results" && selectedTest?.semester_id
        ? String(selectedTest.semester_id)
        : filterSem !== "all"
          ? filterSem
          : "";

  useEffect(() => {
    if (!activeSemesterId) {
      setSections([]);
      setSubjects([]);
      return;
    }
    const cached = semCacheRef.current[activeSemesterId];
    if (cached) {
      setSections(cached.sections);
      setSubjects(cached.subjects);
      if (pendingOpenRef.current === "create_subject") {
        pendingOpenRef.current = null;
        setTimeout(() => setOpenCreateSubject(true), 60);
      }
      return;
    }
    (async () => {
      setLoadingSemDetails(true);
      try {
        const res = await fetchHODMCQMetadata({
          branch_id: activeBranchId || undefined,
          semester_id: activeSemesterId,
        });
        if (res.success) {
          const nextSec = res.sections || [];
          const nextSub = res.subjects || [];
          semCacheRef.current[activeSemesterId] = { sections: nextSec, subjects: nextSub };
          setSections(nextSec);
          setSubjects(nextSub);
          if (pendingOpenRef.current === "create_subject") {
            pendingOpenRef.current = null;
            setTimeout(() => setOpenCreateSubject(true), 60);
          }
        }
      } catch {
        // Ignore transient filter fetch error
      } finally {
        setLoadingSemDetails(false);
      }
    })();
  }, [activeSemesterId]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedResSearch(resSearch), 300);
    return () => clearTimeout(t);
  }, [resSearch]);

  const hasRequiredHistoryFilters =
    Boolean(filterSem && filterSem !== "all") &&
    (branches.length <= 1 || (Boolean(filterBranch) && filterBranch !== "all"));

  const loadTests = useCallback(async () => {
    if (!hasRequiredHistoryFilters) {
      setTests([]);
      setPagination(null);
      setLoadingTests(false);
      return;
    }
    setLoadingTests(true);
    try {
      const res = await fetchHODMCQTests({
        page,
        page_size: 10,
        batch_id: filterBatch,
        branch_id: filterBranch,
        semester_id: filterSem,
        subject_id: filterSubject,
        status: filterStatus,
        exam_pattern: filterPattern,
        search: debouncedSearch,
      });
      if (res.success) {
        setTests(res.tests || []);
        setPagination(res.pagination || null);
      }
    } finally {
      setLoadingTests(false);
    }
  }, [hasRequiredHistoryFilters, page, refreshTick, filterBatch, filterBranch, filterSem, filterSubject, filterStatus, filterPattern, debouncedSearch]);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  const loadResults = useCallback(async () => {
    if (!selectedTest || activeTab !== "results") return;
    setLoadingResults(true);
    try {
      const res = await fetchHODMCQTestResults(selectedTest.id, {
        page: resPage,
        page_size: 15,
        status: resStatus,
        section_id: resSection,
        batch_id: resBatch,
        window_mode: resWindowMode,
        search: debouncedResSearch,
      });
      if (res.success) {
        setAttempts(res.attempts || []);
        setResPagination(res.pagination || null);
      }
    } finally {
      setLoadingResults(false);
    }
  }, [selectedTest, activeTab, resPage, resStatus, resSection, resBatch, resWindowMode, debouncedResSearch]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  const handleQuestionCountChange = (val: string) => {
    setQuestionCount(val);
    const n = parseInt(val, 10);
    if (!Number.isFinite(n) || n < 1 || n > 200) return;
    setQuestions((prev) => {
      if (n === prev.length) return prev;
      if (n > prev.length) {
        return [...prev, ...Array.from({ length: n - prev.length }, emptyQuestion)];
      }
      return prev.slice(0, n);
    });
  };

  const applyPatternPreset = (pattern: "neet" | "jee" | "custom") => {
    setExamPattern(pattern);
    if (pattern === "neet" || pattern === "jee") {
      setMarksPerQ("4");
      setNegativeMarks("1");
      setEnableMonitoring(true);
      setRequireFullscreen(true);
    } else {
      setMarksPerQ("1");
      setNegativeMarks("0");
    }
  };

  const updateQuestion = (index: number, field: keyof QuestionDraft, value: string) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, [field]: value } : q)));
  };

  const resetForm = () => {
    setEditingTestId(null);
    setTitle("");
    setDescription("");
    setExamPattern("neet");
    setSelectedSem("");
    setSelectedSection("all");
    setSelectedSubject("");
    setDurationMinutes("60");
    setQuestionCount("5");
    setMarksPerQ("4");
    setNegativeMarks("1");
    setStartTime("");
    setEndTime("");
    setEnableMonitoring(true);
    setRequireFullscreen(true);
    setMaxTabSwitches("3");
    setAutoSubmitOnViolation(true);
    setShuffleQuestions(false);
    setShowResultsImmediately(true);
    setQuestions(Array.from({ length: 5 }, emptyQuestion));
  };

  const toLocalInputFormat = (isoStr?: string | null) => {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleEditTest = async (testId: number) => {
    setLoadingEdit(true);
    try {
      const res = await fetchHODMCQTestDetail(testId);
      if (!res.success) {
        toast({ variant: "destructive", title: "Error", description: res.message || "Failed to load test." });
        return;
      }
      const t = res.test;
      setEditingTestId(t.id);
      setTitle(t.title || "");
      setDescription(t.description || "");
      setExamPattern(t.exam_pattern || "custom");
      if (t.branch_id) setSelectedBranch(String(t.branch_id));
      setSelectedSem(t.semester_id ? String(t.semester_id) : "");
      setSelectedSection(t.section_id ? String(t.section_id) : "all");
      setSelectedSubject(t.subject_id ? String(t.subject_id) : "");
      setDurationMinutes(String(t.duration_minutes ?? 60));
      setMarksPerQ(String(t.marks_per_question ?? 4));
      setNegativeMarks(String(t.negative_marks ?? 0));
      setStartTime(toLocalInputFormat(t.start_time));
      setEndTime(toLocalInputFormat(t.end_time));
      setEnableMonitoring(Boolean(t.enable_monitoring));
      setRequireFullscreen(Boolean(t.require_fullscreen));
      setMaxTabSwitches(String(t.max_tab_switches ?? 3));
      setAutoSubmitOnViolation(Boolean(t.auto_submit_on_violation));
      setShuffleQuestions(Boolean(t.shuffle_questions));
      setShowResultsImmediately(Boolean(t.show_results_immediately));
      const loadedQs = (res.questions || []).map((q: any) => ({
        id: q.id,
        question_text: q.question_text,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_option: q.correct_option,
        explanation: q.explanation || "",
      }));
      setQuestions(loadedQs.length > 0 ? loadedQs : [emptyQuestion()]);
      setQuestionCount(String(loadedQs.length || 1));
      setActiveTab("create");
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleCreateTest = async (publishNow: boolean) => {
    if (!title.trim() || !selectedSem || !selectedSubject) {
      toast({ variant: "destructive", title: "Missing Details", description: `Please enter title, ${semTerm}, and subject.` });
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question_text.trim() || !q.option_a.trim() || !q.option_b.trim() || !q.option_c.trim() || !q.option_d.trim()) {
        toast({ variant: "destructive", title: `Question #${i + 1} Incomplete`, description: "Please fill the question text and all 4 options." });
        return;
      }
    }

    setSubmittingTest(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        exam_pattern: examPattern,
        semester_id: Number(selectedSem),
        section_id: selectedSection !== "all" ? Number(selectedSection) : null,
        subject_id: Number(selectedSubject),
        duration_minutes: Number(durationMinutes) || 60,
        marks_per_question: Number(marksPerQ) || 4,
        negative_marks: Number(negativeMarks) || 0,
        start_time: startTime || null,
        end_time: endTime || null,
        enable_monitoring: enableMonitoring,
        require_fullscreen: requireFullscreen,
        max_tab_switches: Number(maxTabSwitches) || 3,
        auto_submit_on_violation: autoSubmitOnViolation,
        shuffle_questions: shuffleQuestions,
        show_results_immediately: showResultsImmediately,
        publish_now: publishNow,
        questions,
      };
      const res = editingTestId
        ? await updateHODMCQTest(editingTestId, payload)
        : await createHODMCQTest(payload);

      if (res.success) {
        toast({
          title: editingTestId ? "Test Updated!" : publishNow ? "Test Published!" : "Saved as Draft",
          description: `${res.test.title} (${res.test.total_questions} questions).`,
        });
        if (res.test?.branch_id) setFilterBranch(String(res.test.branch_id));
        if (res.test?.semester_id) setFilterSem(String(res.test.semester_id));
        setFilterSubject("all");
        setFilterStatus("all");
        setFilterPattern("all");
        resetForm();
        setActiveTab("history");
        setPage(1);
        setRefreshTick((t) => t + 1);
      } else {
        toast({ variant: "destructive", title: "Error", description: res.message || "Failed to save test." });
      }
    } finally {
      setSubmittingTest(false);
    }
  };

  const handleStatusChange = async (testId: number, status: "draft" | "published" | "closed") => {
    const res = await updateHODMCQTestStatus(testId, status);
    if (res.success) {
      toast({ title: "Updated", description: res.message });
      loadTests();
    } else {
      toast({ variant: "destructive", title: "Error", description: res.message || "Failed to update status." });
    }
  };

  const handleDeleteTest = async (testId: number) => {
    const res = await deleteHODMCQTest(testId);
    if (res.success) {
      toast({ title: "Deleted", description: "Test removed." });
      loadTests();
    } else {
      toast({ variant: "destructive", title: "Error", description: res.message || "Failed to delete test." });
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction || actionBusy) return;
    const { type, test } = confirmAction;
    setActionBusy(true);
    try {
      if (type === "delete") {
        await handleDeleteTest(test.id);
      } else if (type === "publish") {
        await handleStatusChange(test.id, "published");
      } else if (type === "close") {
        await handleStatusChange(test.id, "closed");
      } else if (type === "edit") {
        await handleEditTest(test.id);
      }
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const openAttemptDetail = async (attemptId: number) => {
    if (!selectedTest) return;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await fetchHODMCQAttemptDetail(selectedTest.id, attemptId);
      if (res.success) setDetailData(res);
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredCreateSubjects = selectedSem
    ? subjects.filter((s) => String(s.semester_id) === String(selectedSem))
    : subjects;
  const filteredCreateSections = selectedSem
    ? sections.filter((s) => String(s.semester_id) === String(selectedSem))
    : [];
  const filteredHistorySubjects = filterSem !== "all"
    ? subjects.filter((s) => String(s.semester_id) === String(filterSem))
    : subjects;

  const cardCls = theme === "dark" ? "bg-card border-border" : "bg-white border-gray-200";

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-primary" />
            MCQ &amp; Competitive Tests (NEET / JEE)
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Create timed, proctored MCQ exams with negative marking for any {semTerm.toLowerCase()} or PUC year, and review student results.
          </p>
        </div>
        {activeTab !== "create" && (
          <Button onClick={() => { resetForm(); setActiveTab("create"); }} className="gap-2">
            <Plus className="w-4 h-4" />
            Create MCQ Test
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="w-full">
        <TabsList className="inline-flex h-auto flex-wrap max-w-full">
          <TabsTrigger value="history">Test History</TabsTrigger>
          <TabsTrigger value="create">{editingTestId ? "Edit Test" : "Create New Test"}</TabsTrigger>
          {selectedTest && <TabsTrigger value="results" className="max-w-[220px] truncate">Results: {selectedTest.title}</TabsTrigger>}
        </TabsList>

        {/* ─── TAB 1: TEST HISTORY & FILTERS ──────────────────────────────── */}
        <TabsContent value="history" className="space-y-4 mt-4">
          <Card className={cardCls}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Filter Tests</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                <Input
                  placeholder="Search test or subject..."
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                />
              </div>

              {loadingMeta ? (
                <Skeleton className="h-10 w-full" />
              ) : batches.length > 0 && (
                <Select
                  value={filterBatch}
                  onValueChange={(v) => {
                    setFilterBatch(v);
                    setPage(1);
                    if (branches.length > 1 && (!filterBranch || filterBranch === "all")) {
                      setTimeout(() => setOpenHistoryBranch(true), 60);
                    } else if (filterSem === "all") {
                      setTimeout(() => setOpenHistorySem(true), 60);
                    }
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="All Batches" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Batches</SelectItem>
                    {batches.map((b) => (
                      <SelectItem key={b.id} value={String(b.id)}>Batch {b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {loadingMeta ? (
                <Skeleton className="h-10 w-full" />
              ) : branches.length > 1 && (
                <Select
                  open={openHistoryBranch}
                  onOpenChange={setOpenHistoryBranch}
                  value={filterBranch}
                  onValueChange={(v) => {
                    setFilterBranch(v);
                    setFilterSem("all");
                    setFilterSubject("all");
                    setPage(1);
                    if (v !== "all") {
                      pendingOpenRef.current = "history_sem";
                    }
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Select Branch" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {loadingSemesters ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <Select
                  open={openHistorySem}
                  onOpenChange={setOpenHistorySem}
                  value={filterSem}
                  onValueChange={(v) => {
                    setFilterSem(v);
                    setFilterSubject("all");
                    setPage(1);
                  }}
                  disabled={branches.length > 1 && filterBranch === "all"}
                >
                  <SelectTrigger><SelectValue placeholder={branches.length > 1 && filterBranch === "all" ? "Select Branch first" : `Select ${semTerm}`} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All {semTerm}s</SelectItem>
                    {semesters.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {semTerm} {s.number} ({s.branch_name})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {loadingSemDetails ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <Select value={filterSubject} onValueChange={(v) => { setFilterSubject(v); setPage(1); }} disabled={filterSem === "all"}>
                  <SelectTrigger><SelectValue placeholder={filterSem === "all" ? `Select ${semTerm} first` : "All Subjects"} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Subjects</SelectItem>
                    {filteredHistorySubjects.map((sub) => (
                      <SelectItem key={sub.id} value={String(sub.id)}>
                        {sub.name} ({sub.subject_code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Select value={filterPattern} onValueChange={(v) => { setFilterPattern(v); setPage(1); }}>
                <SelectTrigger><SelectValue placeholder="All Patterns" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Patterns</SelectItem>
                  <SelectItem value="neet">NEET Pattern</SelectItem>
                  <SelectItem value="jee">JEE Pattern</SelectItem>
                  <SelectItem value="custom">Custom MCQ</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filterStatus} onValueChange={(v) => { setFilterStatus(v); setPage(1); }}>
                <SelectTrigger><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="published">Published (Live)</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card className={cardCls}>
            <CardContent className="p-0">
              {loadingMeta || loadingSemesters ? (
                <div className="p-6"><SkeletonList items={4} /></div>
              ) : !hasRequiredHistoryFilters ? (
                <div className={`flex flex-col items-center justify-center py-20 px-4 rounded-lg border-2 border-dashed ${theme === "dark" ? "border-border bg-card/30" : "border-gray-200 bg-gray-50/50"}`}>
                  <div className={`p-4 rounded-full mb-4 ${theme === "dark" ? "bg-primary/10" : "bg-primary/5"}`}>
                    {branches.length > 1 && (!filterBranch || filterBranch === "all") ? (
                      <Building2 className="w-10 h-10 text-primary opacity-60" />
                    ) : (
                      <ClipboardCheck className="w-10 h-10 text-primary opacity-60" />
                    )}
                  </div>
                  <h3 className={`text-lg font-semibold mb-2 ${theme === "dark" ? "text-foreground" : "text-gray-900"}`}>
                    {branches.length > 1 && (!filterBranch || filterBranch === "all")
                      ? "Select a Branch"
                      : `Select a ${semTerm}`}
                  </h3>
                  <p className={`text-center max-w-sm text-sm ${theme === "dark" ? "text-muted-foreground" : "text-gray-500"}`}>
                    {branches.length > 1 && (!filterBranch || filterBranch === "all")
                      ? "Please select a branch from the dropdown above to view and manage its MCQ tests."
                      : `Please select a ${semTerm.toLowerCase()} from the dropdown above to view and manage its MCQ tests.`}
                  </p>
                </div>
              ) : loadingTests ? (
                <div className="p-6"><SkeletonList items={4} /></div>
              ) : tests.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground">
                  <ClipboardCheck className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">No MCQ tests found</p>
                  <p className="text-xs mt-1">Create a new NEET/JEE or custom MCQ test to get started.</p>
                </div>
              ) : (
                <>
                  {/* Mobile & Tablet Card View */}
                  <div className="xl:hidden divide-y">
                    {tests.map((t) => (
                      <div key={t.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-base truncate">{t.title}</div>
                            <div className="text-xs text-muted-foreground">
                              {t.subject_name} ({t.subject_code}) · {t.total_questions} Qs · {t.duration_minutes}m
                            </div>
                          </div>
                          <Badge variant={t.status === "published" ? "default" : t.status === "closed" ? "secondary" : "outline"} className="capitalize whitespace-nowrap shrink-0">
                            {t.status}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <Badge variant="outline" className="whitespace-nowrap">
                            {semTerm} {t.semester_number} · {t.section_name}
                          </Badge>
                          <Badge variant="outline" className="uppercase whitespace-nowrap">
                            {t.exam_pattern} (+{t.marks_per_question} / -{t.negative_marks})
                          </Badge>
                          {t.created_by_name && (
                            <Badge variant="outline" className="whitespace-nowrap border-primary/40 bg-primary/5 text-primary">
                              By {t.created_by_name}{t.created_by_role ? ` (${t.created_by_role.toUpperCase()})` : ""}
                            </Badge>
                          )}
                          {t.enable_monitoring && (
                            <Badge variant="secondary" className="gap-1 whitespace-nowrap">
                              <ShieldCheck className="w-3 h-3 text-primary" />
                              Max {t.max_tab_switches} warnings
                            </Badge>
                          )}
                          <span className="text-muted-foreground whitespace-nowrap">
                            {t.submitted_count} / {t.attempt_count} submitted · Avg:{" "}
                            <b>{t.submitted_count > 0 && t.avg_score !== null ? `${t.avg_score} / ${t.max_score}` : "—"}</b>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button size="sm" variant="outline" disabled={loadingEdit} onClick={() => setConfirmAction({ type: "edit", test: t })}>
                            <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => { setSelectedTest(t); setResPage(1); setActiveTab("results"); }}>
                            <Eye className="w-3.5 h-3.5 mr-1" /> Results
                          </Button>
                          {t.status === "draft" && (
                            <Button size="sm" onClick={() => setConfirmAction({ type: "publish", test: t })}>Publish</Button>
                          )}
                          {t.status === "published" && (
                            <Button size="sm" variant="secondary" onClick={() => setConfirmAction({ type: "close", test: t })}>Close</Button>
                          )}
                          <Button size="sm" variant="ghost" className="text-destructive ml-auto" onClick={() => setConfirmAction({ type: "delete", test: t })}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Wide Desktop Table View */}
                  <div className="hidden xl:block overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Test Title &amp; Subject</TableHead>
                          <TableHead className="whitespace-nowrap">{semTerm} / Sec</TableHead>
                          <TableHead className="whitespace-nowrap">Marking</TableHead>
                          <TableHead className="whitespace-nowrap">Monitoring</TableHead>
                          <TableHead className="whitespace-nowrap">Attempts &amp; Avg</TableHead>
                          <TableHead className="whitespace-nowrap">Status</TableHead>
                          <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tests.map((t) => (
                          <TableRow key={t.id}>
                            <TableCell>
                              <div className="font-semibold flex flex-wrap items-center gap-1.5">
                                <span>{t.title}</span>
                                {t.created_by_name && (
                                  <Badge variant="outline" className="text-[10px] font-normal whitespace-nowrap border-primary/40 bg-primary/5 text-primary">
                                    By {t.created_by_name}{t.created_by_role ? ` · ${t.created_by_role.toUpperCase()}` : ""}
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {t.subject_name} ({t.subject_code}) · {t.total_questions} Qs · {t.duration_minutes}m
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <div className="text-sm font-medium">{semTerm} {t.semester_number}</div>
                              <div className="text-xs text-muted-foreground">{t.section_name}</div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge variant="outline" className="uppercase mr-1">{t.exam_pattern}</Badge>
                              <span className="text-xs font-medium text-emerald-600">+{t.marks_per_question}</span>
                              {" / "}
                              <span className="text-xs font-medium text-red-500">-{t.negative_marks}</span>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {t.enable_monitoring ? (
                                <Badge variant="secondary" className="gap-1 text-xs whitespace-nowrap">
                                  <ShieldCheck className="w-3 h-3 text-primary" />
                                  Max {t.max_tab_switches} warnings
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">Off</span>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <div className="text-xs font-medium">{t.submitted_count} / {t.attempt_count} submitted</div>
                              <div className="text-xs text-muted-foreground">
                                {t.submitted_count > 0 && t.avg_score !== null
                                  ? `Avg: ${t.avg_score} / ${t.max_score}`
                                  : "Avg: —"}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge variant={t.status === "published" ? "default" : t.status === "closed" ? "secondary" : "outline"} className="capitalize whitespace-nowrap">
                                {t.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right space-x-1 whitespace-nowrap">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={loadingEdit}
                                onClick={() => setConfirmAction({ type: "edit", test: t })}
                              >
                                <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => { setSelectedTest(t); setResPage(1); setActiveTab("results"); }}
                              >
                                <Eye className="w-3.5 h-3.5 mr-1" /> Results
                              </Button>
                              {t.status === "draft" && (
                                <Button size="sm" onClick={() => setConfirmAction({ type: "publish", test: t })}>Publish</Button>
                              )}
                              {t.status === "published" && (
                                <Button size="sm" variant="secondary" onClick={() => setConfirmAction({ type: "close", test: t })}>Close</Button>
                              )}
                              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirmAction({ type: "delete", test: t })}>
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
            {pagination && pagination.total_pages > 1 && (
              <CardFooter className="flex items-center justify-between border-t py-3">
                <span className="text-xs text-muted-foreground">
                  Page {pagination.page} of {pagination.total_pages} ({pagination.total_count} tests)
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={!pagination.has_previous} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft className="w-4 h-4" /> Prev
                  </Button>
                  <Button size="sm" variant="outline" disabled={!pagination.has_next} onClick={() => setPage((p) => p + 1)}>
                    Next <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardFooter>
            )}
          </Card>
        </TabsContent>

        {/* ─── TAB 2: CREATE MCQ TEST ─────────────────────────────────────── */}
        <TabsContent value="create" className="space-y-6 mt-4">
          <Card className={cardCls}>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle>Test Configuration &amp; Marking Scheme</CardTitle>
                  <CardDescription>Choose pattern, target {semTerm.toLowerCase()}, negative marks, and proctoring rules.</CardDescription>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Button type="button" size="sm" variant={examPattern === "neet" ? "default" : "outline"} onClick={() => applyPatternPreset("neet")}>
                    NEET (+4 / -1)
                  </Button>
                  <Button type="button" size="sm" variant={examPattern === "jee" ? "default" : "outline"} onClick={() => applyPatternPreset("jee")}>
                    JEE (+4 / -1)
                  </Button>
                  <Button type="button" size="sm" variant={examPattern === "custom" ? "default" : "outline"} onClick={() => applyPatternPreset("custom")}>
                    Custom (+1 / 0)
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>Test Title *</Label>
                  <Input placeholder="e.g., Physics Unit Test 1 (NEET)" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>

                {branches.length > 1 && (
                  <div className="space-y-1.5">
                    <Label>Branch / Department *</Label>
                    {loadingMeta ? (
                      <Skeleton className="h-10 w-full" />
                    ) : (
                      <Select
                        value={selectedBranch}
                        onValueChange={(v) => {
                          setSelectedBranch(v);
                          setSelectedSem("");
                          setSelectedSubject("");
                          setSelectedSection("all");
                          pendingOpenRef.current = "create_sem";
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Select Branch" /></SelectTrigger>
                        <SelectContent>
                          {branches.map((b) => (
                            <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>{semTerm} / PUC Year *</Label>
                  {loadingSemesters ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <Select
                      open={openCreateSem}
                      onOpenChange={setOpenCreateSem}
                      value={selectedSem}
                      onValueChange={(v) => {
                        setSelectedSem(v);
                        setSelectedSubject("");
                        setSelectedSection("all");
                        pendingOpenRef.current = "create_subject";
                      }}
                      disabled={!selectedBranch && branches.length > 1}
                    >
                      <SelectTrigger><SelectValue placeholder={`Select ${semTerm}`} /></SelectTrigger>
                      <SelectContent>
                        {semesters.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>{semTerm} {s.number} ({s.branch_name})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Subject *</Label>
                  {loadingSemDetails ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <Select
                      open={openCreateSubject}
                      onOpenChange={setOpenCreateSubject}
                      value={selectedSubject}
                      onValueChange={(v) => {
                        setSelectedSubject(v);
                        setTimeout(() => setOpenCreateSection(true), 60);
                      }}
                      disabled={!selectedSem}
                    >
                      <SelectTrigger><SelectValue placeholder="Select Subject" /></SelectTrigger>
                      <SelectContent>
                        {filteredCreateSubjects.map((sub) => (
                          <SelectItem key={sub.id} value={String(sub.id)}>{sub.name} ({sub.subject_code})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Section (Optional)</Label>
                  {loadingSemDetails ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <Select
                      open={openCreateSection}
                      onOpenChange={setOpenCreateSection}
                      value={selectedSection}
                      onValueChange={setSelectedSection}
                      disabled={!selectedSem}
                    >
                      <SelectTrigger><SelectValue placeholder="All Sections" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Sections</SelectItem>
                        {filteredCreateSections.map((sec) => (
                          <SelectItem key={sec.id} value={String(sec.id)}>Section {sec.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Number of Questions *</Label>
                  <Input type="number" min={1} max={200} value={questionCount} onChange={(e) => handleQuestionCountChange(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>Duration (Minutes) *</Label>
                  <Input type="number" min={1} max={300} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>Marks per Correct Answer</Label>
                  <Input type="number" step="0.25" min={0.25} value={marksPerQ} onChange={(e) => setMarksPerQ(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>Negative Marks Deduction (0 = None)</Label>
                  <Input type="number" step="0.25" min={0} value={negativeMarks} onChange={(e) => setNegativeMarks(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>Max Tab Switches Allowed</Label>
                  <Input type="number" min={1} max={20} value={maxTabSwitches} onChange={(e) => setMaxTabSwitches(e.target.value)} disabled={!enableMonitoring} />
                </div>

                <div className="space-y-1.5">
                  <Label>Start Window (Optional)</Label>
                  <Input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>End Window (Optional)</Label>
                  <Input type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Instructions / Description</Label>
                <Textarea placeholder="Exam instructions for students..." value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t">
                <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
                  <Label className="text-xs cursor-pointer">Proctored Monitoring</Label>
                  <Switch checked={enableMonitoring} onCheckedChange={setEnableMonitoring} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
                  <Label className="text-xs cursor-pointer">Require Fullscreen</Label>
                  <Switch checked={requireFullscreen} onCheckedChange={setRequireFullscreen} disabled={!enableMonitoring} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
                  <Label className="text-xs cursor-pointer">Auto-Submit Violation</Label>
                  <Switch checked={autoSubmitOnViolation} onCheckedChange={setAutoSubmitOnViolation} disabled={!enableMonitoring} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
                  <Label className="text-xs cursor-pointer">Shuffle Questions</Label>
                  <Switch checked={shuffleQuestions} onCheckedChange={setShuffleQuestions} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
                  <Label className="text-xs cursor-pointer">Instant Results</Label>
                  <Switch checked={showResultsImmediately} onCheckedChange={setShowResultsImmediately} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Dynamic Questions List */}
          <div className="space-y-4">
            {questions.map((q, idx) => (
              <Card key={idx} className={cardCls}>
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <CardTitle className="text-sm font-semibold">Question {idx + 1} of {questions.length}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Label className="text-xs">Correct Option:</Label>
                    <Select value={q.correct_option} onValueChange={(v: any) => updateQuestion(idx, "correct_option", v)}>
                      <SelectTrigger className="w-24 h-8"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="A">Option A</SelectItem>
                        <SelectItem value="B">Option B</SelectItem>
                        <SelectItem value="C">Option C</SelectItem>
                        <SelectItem value="D">Option D</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Textarea
                    placeholder={`Enter Question ${idx + 1}...`}
                    value={q.question_text}
                    onChange={(e) => updateQuestion(idx, "question_text", e.target.value)}
                    rows={2}
                  />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(["A", "B", "C", "D"] as const).map((opt) => {
                      const field = `option_${opt.toLowerCase()}` as keyof QuestionDraft;
                      return (
                        <div key={opt} className="flex items-center gap-2">
                          <Badge variant={q.correct_option === opt ? "default" : "outline"} className="w-7 h-7 justify-center shrink-0">
                            {opt}
                          </Badge>
                          <Input
                            placeholder={`Option ${opt}`}
                            value={q[field]}
                            onChange={(e) => updateQuestion(idx, field, e.target.value)}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <Input
                    placeholder="Solution / Explanation (optional, shown after submission)"
                    value={q.explanation}
                    onChange={(e) => updateQuestion(idx, "explanation", e.target.value)}
                  />
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex justify-end gap-3 pb-6 flex-wrap">
            {editingTestId && (
              <Button variant="ghost" disabled={submittingTest} onClick={() => { resetForm(); setActiveTab("history"); }}>
                Cancel Edit
              </Button>
            )}
            <Button variant="outline" disabled={submittingTest} onClick={() => handleCreateTest(false)}>
              {editingTestId ? "Save as Draft" : "Save as Draft"}
            </Button>
            <Button disabled={submittingTest} onClick={() => handleCreateTest(true)}>
              {submittingTest && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editingTestId ? "Save & Publish Changes" : "Publish Test Now"}
            </Button>
          </div>
        </TabsContent>

        {/* ─── TAB 3: TEST RESULTS & STUDENT BREAKDOWN ────────────────────── */}
        <TabsContent value="results" className="space-y-4 mt-4">
          {selectedTest && (
            <>
              <div className="flex items-center justify-between flex-wrap gap-3">
                <Button variant="outline" size="sm" onClick={() => setActiveTab("history")}>
                  <ArrowLeft className="w-4 h-4 mr-1" /> Back to Tests
                </Button>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline" className="whitespace-nowrap">{semTerm} {selectedTest.semester_number}</Badge>
                  <Badge variant="outline" className="whitespace-nowrap">{selectedTest.subject_name}</Badge>
                  <Badge variant="outline" className="whitespace-nowrap">+{selectedTest.marks_per_question} / -{selectedTest.negative_marks}</Badge>
                </div>
              </div>

              <Card className={cardCls}>
                <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                    <Input placeholder="Search student or USN..." className="pl-9" value={resSearch} onChange={(e) => { setResSearch(e.target.value); setResPage(1); }} />
                  </div>
                  {batches.length > 0 && (
                    <Select value={resBatch} onValueChange={(v) => { setResBatch(v); setResPage(1); }}>
                      <SelectTrigger><SelectValue placeholder="All Batches" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Batches</SelectItem>
                        {batches.map((b) => (
                          <SelectItem key={b.id} value={String(b.id)}>Batch {b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Select value={resStatus} onValueChange={(v) => { setResStatus(v); setResPage(1); }}>
                    <SelectTrigger><SelectValue placeholder="All Statuses" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Attempt Statuses</SelectItem>
                      <SelectItem value="submitted">Submitted</SelectItem>
                      <SelectItem value="auto_submitted">Auto Submitted</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={resWindowMode} onValueChange={(v) => { setResWindowMode(v); setResPage(1); }}>
                    <SelectTrigger><SelectValue placeholder="All Windows" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Attempt Windows</SelectItem>
                      <SelectItem value="in_window">In Window (On Time)</SelectItem>
                      <SelectItem value="after_window">Taken After Window</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={resSection} onValueChange={(v) => { setResSection(v); setResPage(1); }}>
                    <SelectTrigger><SelectValue placeholder="All Sections" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Sections</SelectItem>
                      {sections
                        .filter((sec) => String(sec.semester_id) === String(selectedTest.semester_id))
                        .map((sec) => (
                          <SelectItem key={sec.id} value={String(sec.id)}>Section {sec.name}</SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              <Card className={cardCls}>
                <CardContent className="p-0">
                  {loadingResults ? (
                    <div className="p-6"><SkeletonList items={5} /></div>
                  ) : attempts.length === 0 ? (
                    <div className="p-12 text-center text-muted-foreground">
                      <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
                      <p>No student attempts recorded yet.</p>
                    </div>
                  ) : (
                    <>
                      {/* Mobile & Tablet Cards */}
                      <div className="xl:hidden divide-y">
                        {attempts.map((a) => (
                          <div key={a.id} className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{a.student_name}</div>
                                <div className="text-xs text-muted-foreground">{a.usn} · Sec {a.section_name}</div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1 justify-end shrink-0">
                                <Badge variant={a.status === "auto_submitted" ? "destructive" : a.status === "submitted" ? "default" : "secondary"} className="capitalize whitespace-nowrap">
                                  {a.status.replace("_", " ")}
                                </Badge>
                                {a.taken_after_window && (
                                  <Badge variant="outline" className="border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] whitespace-nowrap">
                                    After Window
                                  </Badge>
                                )}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="rounded border p-2">
                                <div className="text-muted-foreground">Net Score</div>
                                <div className="font-bold whitespace-nowrap">{a.net_score} / {a.max_score} ({a.percentage}%)</div>
                              </div>
                              <div className="rounded border p-2">
                                <div className="text-muted-foreground">C / W / U</div>
                                <div className="whitespace-nowrap">
                                  <span className="text-emerald-600 font-semibold">{a.correct_count}</span> /{" "}
                                  <span className="text-red-500 font-semibold">{a.wrong_count}</span> /{" "}
                                  <span className="text-muted-foreground">{a.unattempted_count}</span>
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap gap-1">
                                {(a.violation_count || a.tab_switch_count || a.fullscreen_exit_count) > 0 ? (
                                  <>
                                    {(a.tab_warnings ?? (a.tab_switch_count || 0) + (a.fullscreen_exit_count || 0)) > 0 && (
                                      <Badge variant="destructive" className="text-[10px] gap-1 whitespace-nowrap">
                                        <AlertTriangle className="w-2.5 h-2.5" /> Tab: {a.tab_warnings ?? (a.tab_switch_count || 0) + (a.fullscreen_exit_count || 0)}
                                      </Badge>
                                    )}
                                    {(a.mic_warnings || 0) > 0 && (
                                      <Badge variant="outline" className="text-[10px] border-amber-500/60 text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                        Mic: {a.mic_warnings}
                                      </Badge>
                                    )}
                                    {(a.camera_warnings || 0) > 0 && (
                                      <Badge variant="outline" className="text-[10px] border-purple-500/60 text-purple-600 dark:text-purple-400 whitespace-nowrap">
                                        Cam: {a.camera_warnings}
                                      </Badge>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-xs text-emerald-600">Clean</span>
                                )}
                              </div>
                              <Button size="sm" variant="outline" className="whitespace-nowrap" onClick={() => openAttemptDetail(a.id)}>
                                <Eye className="w-3.5 h-3.5 mr-1" /> Inspect
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden xl:block overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="whitespace-nowrap">Student</TableHead>
                              <TableHead className="whitespace-nowrap">Sec</TableHead>
                              <TableHead className="whitespace-nowrap">Status</TableHead>
                              <TableHead className="whitespace-nowrap">C / W / U</TableHead>
                              <TableHead className="whitespace-nowrap">Deduction</TableHead>
                              <TableHead className="whitespace-nowrap">Net Score</TableHead>
                              <TableHead className="whitespace-nowrap">Violations</TableHead>
                              <TableHead className="text-right whitespace-nowrap">Paper</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {attempts.map((a) => (
                              <TableRow key={a.id}>
                                <TableCell className="whitespace-nowrap">
                                  <div className="font-semibold">{a.student_name}</div>
                                  <div className="text-xs text-muted-foreground">{a.usn}</div>
                                </TableCell>
                                <TableCell className="whitespace-nowrap">{a.section_name}</TableCell>
                                <TableCell className="whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <Badge variant={a.status === "auto_submitted" ? "destructive" : a.status === "submitted" ? "default" : "secondary"} className="capitalize whitespace-nowrap">
                                      {a.status.replace("_", " ")}
                                    </Badge>
                                    {a.taken_after_window && (
                                      <Badge variant="outline" className="border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] whitespace-nowrap">
                                        After Window
                                      </Badge>
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell className="text-xs whitespace-nowrap">
                                  <span className="text-emerald-600 font-semibold">{a.correct_count}</span> /{" "}
                                  <span className="text-red-500 font-semibold">{a.wrong_count}</span> /{" "}
                                  <span className="text-muted-foreground">{a.unattempted_count}</span>
                                </TableCell>
                                <TableCell className="text-xs text-red-500 font-medium whitespace-nowrap">-{a.negative_marks_deducted}</TableCell>
                                <TableCell className="font-bold whitespace-nowrap">
                                  {a.net_score} / {a.max_score} <span className="text-xs font-normal text-muted-foreground">({a.percentage}%)</span>
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                  {(a.violation_count || a.tab_switch_count || a.fullscreen_exit_count) > 0 ? (
                                    <div className="flex flex-wrap gap-1">
                                      {(a.tab_warnings ?? (a.tab_switch_count || 0) + (a.fullscreen_exit_count || 0)) > 0 && (
                                        <Badge variant="destructive" className="text-[11px] gap-1 whitespace-nowrap">
                                          <AlertTriangle className="w-3 h-3 shrink-0" /> Tab: {a.tab_warnings ?? (a.tab_switch_count || 0) + (a.fullscreen_exit_count || 0)}
                                        </Badge>
                                      )}
                                      {(a.mic_warnings || 0) > 0 && (
                                        <Badge variant="outline" className="text-[11px] border-amber-500/60 text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                          Mic: {a.mic_warnings}
                                        </Badge>
                                      )}
                                      {(a.camera_warnings || 0) > 0 && (
                                        <Badge variant="outline" className="text-[11px] border-purple-500/60 text-purple-600 dark:text-purple-400 whitespace-nowrap">
                                          Cam: {a.camera_warnings}
                                        </Badge>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-emerald-600">Clean</span>
                                  )}
                                </TableCell>
                                <TableCell className="text-right whitespace-nowrap">
                                  <Button size="sm" variant="outline" className="whitespace-nowrap" onClick={() => openAttemptDetail(a.id)}>
                                    <Eye className="w-3.5 h-3.5 mr-1" /> Inspect
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </>
                  )}
                </CardContent>
                {resPagination && resPagination.total_pages > 1 && (
                  <CardFooter className="flex items-center justify-between border-t py-3">
                    <span className="text-xs text-muted-foreground">
                      Page {resPagination.page} of {resPagination.total_pages} ({resPagination.total_count} students)
                    </span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={!resPagination.has_previous} onClick={() => setResPage((p) => p - 1)}>Prev</Button>
                      <Button size="sm" variant="outline" disabled={!resPagination.has_next} onClick={() => setResPage((p) => p + 1)}>Next</Button>
                    </div>
                  </CardFooter>
                )}
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* Individual Student Attempt Scorecard Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[85vh] overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <Award className="w-5 h-5 text-primary" />
              Student Scorecard
              {detailData?.attempt?.taken_after_window && (
                <Badge variant="outline" className="border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]">
                  Taken After Window
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              {detailData?.attempt ? `${detailData.attempt.student_name} (${detailData.attempt.usn})` : "Loading student attempt..."}
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <SkeletonList items={4} />
          ) : detailData?.attempt ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Net Score</div>
                  <div className="text-lg font-bold text-primary">{detailData.attempt.net_score} / {detailData.attempt.max_score}</div>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Correct</div>
                  <div className="text-lg font-bold text-emerald-600">{detailData.attempt.correct_count} <span className="text-xs font-normal">(+{detailData.attempt.positive_marks})</span></div>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Wrong</div>
                  <div className="text-lg font-bold text-red-500">{detailData.attempt.wrong_count} <span className="text-xs font-normal">(-{detailData.attempt.negative_marks_deducted})</span></div>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <div className="text-xs text-muted-foreground">Not Marked</div>
                  <div className="text-lg font-bold text-amber-600 dark:text-amber-400">{detailData.attempt.unattempted_count ?? 0}</div>
                </div>
                <div className="rounded-lg border p-3 text-center col-span-2 sm:col-span-1">
                  <div className="text-xs text-muted-foreground">Tab Switches</div>
                  <div className="text-lg font-bold">{detailData.attempt.tab_switch_count}</div>
                </div>
              </div>

              <MCQMonitoringLogs
                logs={detailData.attempt.violation_logs}
                tabSwitchCount={detailData.attempt.tab_switch_count}
                fullscreenExitCount={detailData.attempt.fullscreen_exit_count}
              />

              <MCQQuestionBreakdown questions={detailData.questions || []} />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Action Confirmation AlertDialog */}
      <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open && !actionBusy) setConfirmAction(null); }}>
        <AlertDialogContent className="w-[94vw] max-w-md rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === "delete"
                ? "Delete MCQ Test?"
                : confirmAction?.type === "publish"
                  ? "Publish MCQ Test?"
                  : confirmAction?.type === "close"
                    ? "Close MCQ Test?"
                    : "Edit MCQ Test?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "delete"
                ? `This will permanently delete "${confirmAction.test.title}" along with all student attempts and scorecards. This action cannot be undone.`
                : confirmAction?.type === "publish"
                  ? `Publish "${confirmAction?.test.title}" so eligible students can view and attempt it?`
                  : confirmAction?.type === "close"
                    ? `Close "${confirmAction?.test.title}"? Students will only be able to attempt it as after-window practice.`
                    : `Open "${confirmAction?.test.title}" in the editor to modify its settings or questions?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={actionBusy}
              onClick={(e) => {
                e.preventDefault();
                handleConfirmAction();
              }}
              className={
                confirmAction?.type === "delete"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : ""
              }
            >
              {actionBusy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              {confirmAction?.type === "delete"
                ? "Delete Test"
                : confirmAction?.type === "publish"
                  ? "Publish"
                  : confirmAction?.type === "close"
                    ? "Close Test"
                    : "Continue to Edit"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default HODMCQTests;
