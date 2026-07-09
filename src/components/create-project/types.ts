export const WIZARD_STEPS = {
  GENERAL: 1,
  CONTEXT: 2,
  USERS_ROLES: 3,
} as const;

export type WizardStep = (typeof WIZARD_STEPS)[keyof typeof WIZARD_STEPS];

export type ObjectiveItem = { id: string; text: string };
export type ScopeItem = { id: string; text: string };
export type SimpleItem = { id: string; text: string };
export type RoleItem = { id: string; name: string; objective: string };
export type StakeholderItem = { id: string; name: string; description: string };

export type ClarifyingOption = { id: string; label: string };
export type ClarifyingQuestionKind = 'singleChoice' | 'multiChoice';

export type LanguageOption = {
  id: string;
  code: string;
  name: string;
  nativeName: string;
};

export type ProjectTypeOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
};

export type ClarifyingQuestion = {
  id: string;
  question: string;
  kind: ClarifyingQuestionKind;
  options: ClarifyingOption[];
};

export type ClarifyingAnswer = {
  questionId: string;
  selectedOptionIds: string[];
  freeText: string;
};

export type WizardErrors = Partial<Record<string, string>>;
