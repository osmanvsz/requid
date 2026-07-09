import { useRef } from 'react';
import { Loader2Icon, PenLineIcon } from 'lucide-react';
import { Button } from '#/components/ui/button';
import { Checkbox } from '#/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '#/components/ui/radio-group';
import { cn } from '#/lib/utils';
import { useCreateProjectStore } from './store';

type Step4ClarifyingQuestionsProps = {
  isPending: boolean;
  onComplete: () => void;
};

export function Step4ClarifyingQuestions({ isPending, onComplete }: Step4ClarifyingQuestionsProps) {
  const { clarifyingQuestions, clarifyingAnswers, setAnswer, prevStep } = useCreateProjectStore();

  if (clarifyingQuestions.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Preguntas aclaratorias</h2>
        <p className="text-sm text-muted-foreground">
          El asistente necesita un poco más de información para perfilar el proyecto.
        </p>
      </div>

      <div className="flex flex-col gap-8">
        {clarifyingQuestions.map((question, index) => {
          const answer = clarifyingAnswers.find((item) => item.questionId === question.id);
          const hasCustomText = !!answer?.freeText;
          const selectedOptionIds = hasCustomText ? [] : (answer?.selectedOptionIds ?? []);

          return (
            <div key={question.id} className="flex flex-col gap-3">
              <p className="text-sm font-medium">
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary mr-2">
                  {index + 1}
                </span>
                {question.question}
              </p>

              {question.kind === 'multiChoice' ? (
                <div className="flex flex-col gap-1.5">
                  {question.options.map((option) => {
                    const isSelected = selectedOptionIds.includes(option.id);
                    const optionInputId = `${question.id}-${option.id}`;

                    return (
                      <label
                        key={option.id}
                        htmlFor={optionInputId}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors select-none',
                          isSelected ? 'border-primary/60 bg-primary/5' : 'border-border hover:bg-accent/50',
                          isPending && 'pointer-events-none opacity-60',
                        )}
                      >
                        <Checkbox
                          id={optionInputId}
                          checked={isSelected}
                          disabled={isPending}
                          onCheckedChange={(checked) => {
                            const nextSelectedOptionIds =
                              checked === true
                                ? [...selectedOptionIds, option.id]
                                : selectedOptionIds.filter((id) => id !== option.id);
                            setAnswer(question.id, nextSelectedOptionIds, '');
                          }}
                        />
                        <span className="text-sm">{option.label}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <RadioGroup
                  value={selectedOptionIds[0] ?? ''}
                  onValueChange={(value) => setAnswer(question.id, value ? [value] : [], '')}
                  className="gap-1.5"
                  disabled={isPending}
                >
                  {question.options.map((option) => {
                    const isSelected = selectedOptionIds[0] === option.id;
                    const optionInputId = `${question.id}-${option.id}`;

                    return (
                      <label
                        key={option.id}
                        htmlFor={optionInputId}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors select-none',
                          isSelected ? 'border-primary/60 bg-primary/5' : 'border-border hover:bg-accent/50',
                          isPending && 'pointer-events-none opacity-60',
                        )}
                      >
                        <RadioGroupItem value={option.id} id={optionInputId} />
                        <span className="text-sm">{option.label}</span>
                      </label>
                    );
                  })}
                </RadioGroup>
              )}

              <CustomAnswerInput
                value={answer?.freeText ?? ''}
                isActive={hasCustomText}
                disabled={isPending}
                onChange={(text) => setAnswer(question.id, [], text)}
                onFocus={() => {
                  if (!hasCustomText) setAnswer(question.id, [], '');
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={prevStep} className="flex-1" disabled={isPending}>
          Atras
        </Button>
        <Button type="button" onClick={onComplete} className="flex-1" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              Creando proyecto...
            </>
          ) : (
            'Crear proyecto'
          )}
        </Button>
      </div>
    </div>
  );
}

function CustomAnswerInput({
  value,
  isActive,
  disabled,
  onChange,
  onFocus,
}: {
  value: string;
  isActive: boolean;
  disabled: boolean;
  onChange: (text: string) => void;
  onFocus: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      role="button"
      tabIndex={-1}
      className={cn(
        'flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
        isActive ? 'border-primary/60 bg-primary/5' : 'border-dashed border-border hover:bg-accent/50',
        disabled && 'pointer-events-none opacity-60',
      )}
      onClick={() => inputRef.current?.focus()}
    >
      <PenLineIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        placeholder="Otra respuesta..."
        disabled={disabled}
        className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
}
