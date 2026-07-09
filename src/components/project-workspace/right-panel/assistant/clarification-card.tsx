'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, LoaderCircleIcon, MessageSquareReplyIcon, XIcon } from 'lucide-react';

import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from '#/components/ui/card';
import { Checkbox } from '#/components/ui/checkbox';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '#/components/ui/field';
import { Progress } from '#/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '#/components/ui/radio-group';
import { Textarea } from '#/components/ui/textarea';
import { cn } from '#/lib/utils';
import type { AssistantClarification, AssistantClarificationAnswer, AssistantClarificationQuestion } from './types';

type DraftAnswer = {
  text: string;
  optionIds: string[];
};

type AssistantClarificationCardProps = {
  clarification: AssistantClarification;
  isPending: boolean;
  onAnswer: (answers: AssistantClarificationAnswer[]) => void;
  onDismiss: () => void;
};

function createInitialAnswers(questions: AssistantClarificationQuestion[]) {
  return Object.fromEntries(
    questions.map((question) => [
      question.id,
      {
        text: '',
        optionIds: [],
      },
    ]),
  ) as Record<string, DraftAnswer>;
}

function isAnswered(question: AssistantClarificationQuestion, answer: DraftAnswer | undefined) {
  if (question.kind === 'text') {
    return Boolean(answer?.text.trim());
  }

  return (answer?.optionIds.length ?? 0) > 0;
}

function buildAnswers(questions: AssistantClarificationQuestion[], draft: Record<string, DraftAnswer>) {
  return questions.map((question) => {
    const answer = draft[question.id] ?? { text: '', optionIds: [] };
    return {
      questionId: question.id,
      text: answer.text.trim() || null,
      optionIds: answer.optionIds,
    };
  });
}

function QuestionField({
  question,
  answer,
  error,
  disabled,
  onChange,
}: {
  question: AssistantClarificationQuestion;
  answer: DraftAnswer;
  error?: string;
  disabled: boolean;
  onChange: (answer: DraftAnswer) => void;
}) {
  const fieldId = `assistant-clarification-${question.id}`;

  if (question.kind === 'text') {
    return (
      <Field data-invalid={Boolean(error)} className="gap-2">
        <FieldLabel htmlFor={fieldId} className="text-sm font-semibold leading-5">
          {question.label}
          {question.required ? null : <Badge variant="outline">Opcional</Badge>}
        </FieldLabel>
        {question.helpText ? <FieldDescription>{question.helpText}</FieldDescription> : null}
        <Textarea
          id={fieldId}
          value={answer.text}
          onChange={(event) => onChange({ ...answer, text: event.target.value })}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          rows={3}
          className="resize-none"
        />
        <FieldError>{error}</FieldError>
      </Field>
    );
  }

  if (question.kind === 'singleChoice') {
    return (
      <FieldSet data-invalid={Boolean(error)} className="gap-3">
        <FieldLegend variant="label" className="mb-0 flex items-center gap-2 text-sm font-semibold leading-5">
          {question.label}
          {question.required ? null : <Badge variant="outline">Opcional</Badge>}
        </FieldLegend>
        {question.helpText ? <FieldDescription>{question.helpText}</FieldDescription> : null}
        <RadioGroup
          value={answer.optionIds[0] ?? ''}
          onValueChange={(value) => onChange({ text: '', optionIds: value ? [value] : [] })}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          className="gap-2"
        >
          {question.options.map((option) => {
            const optionId = `${fieldId}-${option.id}`;
            const checked = answer.optionIds.includes(option.id);
            return (
              <Field
                key={option.id}
                orientation="horizontal"
                data-disabled={disabled}
                className={cn(
                  'items-start rounded-md border px-3 py-2 text-sm leading-5 transition-colors',
                  'hover:bg-muted/50',
                  checked ? 'border-primary bg-primary/5' : 'border-border bg-background',
                  disabled ? 'cursor-not-allowed opacity-60' : null,
                )}
              >
                <RadioGroupItem id={optionId} value={option.id} className="mt-0.5" />
                <FieldLabel htmlFor={optionId} className="min-w-0 cursor-pointer font-medium">
                  {option.label}
                </FieldLabel>
              </Field>
            );
          })}
        </RadioGroup>
        <FieldError>{error}</FieldError>
      </FieldSet>
    );
  }

  return (
    <FieldSet data-invalid={Boolean(error)} className="gap-3">
      <FieldLegend variant="label" className="mb-0 flex items-center gap-2 text-sm font-semibold leading-5">
        {question.label}
        {question.required ? null : <Badge variant="outline">Opcional</Badge>}
      </FieldLegend>
      {question.helpText ? <FieldDescription>{question.helpText}</FieldDescription> : null}
      <FieldGroup data-slot="checkbox-group" className="gap-2">
        {question.options.map((option) => {
          const optionId = `${fieldId}-${option.id}`;
          const checked = answer.optionIds.includes(option.id);
          return (
            <Field
              key={option.id}
              orientation="horizontal"
              data-disabled={disabled}
              className={cn(
                'items-start rounded-md border px-3 py-2 text-sm leading-5 transition-colors',
                'hover:bg-muted/50',
                checked ? 'border-primary bg-primary/5' : 'border-border bg-background',
                disabled ? 'cursor-not-allowed opacity-60' : null,
              )}
            >
              <Checkbox
                id={optionId}
                checked={checked}
                disabled={disabled}
                aria-invalid={Boolean(error)}
                className="mt-0.5"
                onCheckedChange={(value) => {
                  const nextOptionIds =
                    value === true
                      ? [...answer.optionIds, option.id]
                      : answer.optionIds.filter((id) => id !== option.id);
                  onChange({ text: '', optionIds: nextOptionIds });
                }}
              />
              <FieldLabel htmlFor={optionId} className="min-w-0 cursor-pointer font-medium">
                {option.label}
              </FieldLabel>
            </Field>
          );
        })}
      </FieldGroup>
      <FieldError>{error}</FieldError>
    </FieldSet>
  );
}

export default function AssistantClarificationCard({
  clarification,
  isPending,
  onAnswer,
  onDismiss,
}: AssistantClarificationCardProps) {
  const [draft, setDraft] = useState(() => createInitialAnswers(clarification.questions));
  const [submitted, setSubmitted] = useState(false);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);

  useEffect(() => {
    setDraft(createInitialAnswers(clarification.questions));
    setSubmitted(false);
    setActiveQuestionIndex(0);
  }, [clarification.id]);

  const errors = useMemo(() => {
    const nextErrors: Record<string, string> = {};

    clarification.questions.forEach((question) => {
      if (question.required && !isAnswered(question, draft[question.id])) {
        nextErrors[question.id] = 'Responde esta pregunta para continuar.';
      }
    });

    return nextErrors;
  }, [clarification.questions, draft]);

  const currentQuestion = clarification.questions[activeQuestionIndex];
  const visibleErrors = submitted ? errors : {};
  const hasErrors = Object.keys(errors).length > 0;
  const questionCount = clarification.questions.length;
  const isFirstQuestion = activeQuestionIndex === 0;
  const isLastQuestion = activeQuestionIndex === questionCount - 1;
  const progressValue = questionCount > 0 ? Math.round(((activeQuestionIndex + 1) / questionCount) * 100) : 0;

  const goToPreviousQuestion = () => {
    setSubmitted(false);
    setActiveQuestionIndex((current) => Math.max(0, current - 1));
  };

  const goToNextQuestion = () => {
    if (currentQuestion.required && !isAnswered(currentQuestion, draft[currentQuestion.id])) {
      setSubmitted(true);
      return;
    }

    setSubmitted(false);
    setActiveQuestionIndex((current) => Math.min(questionCount - 1, current + 1));
  };

  const submitAnswers = () => {
    setSubmitted(true);
    if (hasErrors) {
      const firstErrorIndex = clarification.questions.findIndex((question) => Boolean(errors[question.id]));
      setActiveQuestionIndex(firstErrorIndex >= 0 ? firstErrorIndex : activeQuestionIndex);
      return;
    }

    onAnswer(buildAnswers(clarification.questions, draft));
  };

  return (
    <form
      className="min-h-0"
      onSubmit={(event) => {
        event.preventDefault();
        submitAnswers();
      }}
    >
      <Card className="max-h-[min(56vh,32rem)] gap-0 overflow-hidden rounded-lg py-0">
        <CardHeader className="shrink-0 gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <CardTitle className="min-w-0 flex-1 truncate text-sm leading-5">{clarification.title}</CardTitle>
            <CardAction>
              <Badge variant="secondary" className="shrink-0">
                {activeQuestionIndex + 1}/{questionCount}
              </Badge>
            </CardAction>
          </div>
          <Progress className="h-1.5" value={progressValue} />
        </CardHeader>

        <CardContent className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <FieldGroup className="gap-5">
            <QuestionField
              key={currentQuestion.id}
              question={currentQuestion}
              answer={draft[currentQuestion.id] ?? { text: '', optionIds: [] }}
              error={visibleErrors[currentQuestion.id]}
              disabled={isPending}
              onChange={(answer) => {
                setDraft((current) => ({ ...current, [currentQuestion.id]: answer }));
              }}
            />
          </FieldGroup>
        </CardContent>

        <CardFooter className="shrink-0 justify-between gap-2 border-t px-4 py-3">
          <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={onDismiss}>
            <XIcon data-icon="inline-start" />
            Descartar
          </Button>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              disabled={isPending || isFirstQuestion}
              onClick={goToPreviousQuestion}
            >
              <ChevronLeftIcon />
              <span className="sr-only">Pregunta anterior</span>
            </Button>

            {isLastQuestion ? (
              <Button type="submit" size="xs" disabled={isPending} className="min-w-0">
                {isPending ? <LoaderCircleIcon data-icon="inline-start" className="animate-spin" /> : null}
                <MessageSquareReplyIcon data-icon="inline-start" />
                <span className="truncate">Responder</span>
              </Button>
            ) : (
              <Button type="button" variant="outline" size="icon-xs" disabled={isPending} onClick={goToNextQuestion}>
                <ChevronRightIcon />
                <span className="sr-only">Siguiente pregunta</span>
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>
    </form>
  );
}
