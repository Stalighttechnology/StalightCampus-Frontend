import React from "react";
import { Badge } from "../ui/badge";
import { CheckCircle2, XCircle, MinusCircle } from "lucide-react";

export interface MCQBreakdownQuestion {
  id: number;
  order_number: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string;
  selected_option: string | null;
  is_correct: boolean | null;
  marks_awarded: number;
  explanation?: string | null;
}

interface MCQQuestionBreakdownProps {
  questions: MCQBreakdownQuestion[];
}

/**
 * Shared question-by-question MCQ scorecard breakdown used by both Student and HOD result dialogs.
 * Clearly distinguishes Correct, Wrong, and Not Marked questions and highlights the Correct Answer.
 */
export const MCQQuestionBreakdown: React.FC<MCQQuestionBreakdownProps> = ({ questions }) => {
  if (!Array.isArray(questions) || questions.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {questions.map((q) => {
        const isNotMarked = q.is_correct === null || !q.selected_option;

        return (
          <div key={q.id} className="rounded-lg border p-3 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium leading-snug">
                Q{q.order_number}. {q.question_text}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                {q.is_correct === true ? (
                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[11px]">
                    Correct
                  </Badge>
                ) : q.is_correct === false ? (
                  <Badge variant="destructive" className="text-[11px]">
                    Wrong
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] flex items-center gap-1"
                  >
                    <MinusCircle className="w-3 h-3" />
                    Not Marked
                  </Badge>
                )}
                <Badge
                  variant={
                    q.is_correct === true
                      ? "default"
                      : q.is_correct === false
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {q.is_correct === true
                    ? `+${q.marks_awarded}`
                    : q.is_correct === false
                      ? `${q.marks_awarded}`
                      : "0"}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {(["A", "B", "C", "D"] as const).map((opt) => {
                const isSelected = q.selected_option === opt;
                const isCorrect = q.correct_option === opt;
                const optionText = q[`option_${opt.toLowerCase()}` as keyof MCQBreakdownQuestion] as string;

                return (
                  <div
                    key={opt}
                    className={`px-2.5 py-2 rounded border flex items-center justify-between gap-2 ${
                      isCorrect
                        ? "border-emerald-500 bg-emerald-500/10 font-medium"
                        : isSelected
                          ? "border-red-500 bg-red-500/10"
                          : "border-border"
                    }`}
                  >
                    <span className="break-words">
                      <b>{opt}.</b> {optionText}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {isCorrect && isSelected && (
                        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] px-1.5 py-0 h-4">
                          Correct · Marked
                        </Badge>
                      )}
                      {isCorrect && !isSelected && (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] px-1.5 py-0 h-4"
                        >
                          Correct Answer
                        </Badge>
                      )}
                      {isSelected && !isCorrect && (
                        <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4">
                          Marked
                        </Badge>
                      )}
                      {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      {isSelected && !isCorrect && <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                    </div>
                  </div>
                );
              })}
            </div>

            {isNotMarked && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Not marked by student • Correct Answer: <b>Option {q.correct_option}</b>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};
