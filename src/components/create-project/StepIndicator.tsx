import { cn } from '#/lib/utils';
import { WIZARD_STEPS } from './types';
import type { WizardStep } from './types';

const MAIN_STEPS = [WIZARD_STEPS.GENERAL, WIZARD_STEPS.CONTEXT, WIZARD_STEPS.USERS_ROLES] as const;

interface StepIndicatorProps {
  currentStep: WizardStep;
}

export function StepIndicator({ currentStep }: StepIndicatorProps) {
  const displayStep = Math.min(currentStep, WIZARD_STEPS.USERS_ROLES);

  return (
    <div className="flex w-full items-center">
      {MAIN_STEPS.map((step, index) => {
        const isCompleted = displayStep > step;
        const isActive = displayStep === step;
        const isLast = index === MAIN_STEPS.length - 1;

        return (
          <div key={step} className={cn('flex items-center', isLast ? 'shrink-0' : 'flex-1')}>
            <div
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                isCompleted || isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-muted-foreground/40 text-muted-foreground',
              )}
            >
              {step}
            </div>

            {!isLast && (
              <div className="relative mx-2 h-px flex-1 overflow-hidden bg-border">
                <div
                  className={cn(
                    'absolute inset-0 bg-primary transition-transform duration-500 origin-left',
                    isCompleted ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
