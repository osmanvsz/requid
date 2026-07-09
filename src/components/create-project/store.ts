import { create } from 'zustand';
import type {
  ClarifyingAnswer,
  ClarifyingQuestion,
  ObjectiveItem,
  RoleItem,
  SimpleItem,
  ScopeItem,
  StakeholderItem,
  WizardErrors,
  WizardStep,
} from './types';
import { WIZARD_STEPS } from './types';

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

type State = {
  currentStep: WizardStep;

  // Step 1
  name: string;
  projectTypeId: string;
  languageId: string;
  description: string;
  importFile: File | null;

  // Step 2
  problemStatement: string;
  objectives: ObjectiveItem[];
  scopeIncluded: ScopeItem[];
  scopeExcluded: ScopeItem[];
  assumptions: SimpleItem[];
  dependencies: SimpleItem[];
  restrictions: SimpleItem[];

  // Step 3
  roles: RoleItem[];
  stakeholders: StakeholderItem[];

  // Step 4
  clarifyingQuestions: ClarifyingQuestion[];
  clarifyingAnswers: ClarifyingAnswer[];

  errors: WizardErrors;
};

type Actions = {
  // Navigation
  goToStep: (step: WizardStep) => void;
  nextStep: () => void;
  prevStep: () => void;
  setErrors: (errors: WizardErrors) => void;
  clearErrors: () => void;

  // Step 1
  setName: (name: string) => void;
  setProjectTypeId: (id: string) => void;
  setLanguageId: (id: string) => void;
  setDescription: (desc: string) => void;
  setImportFile: (file: File | null) => void;

  // Step 2
  setProblemStatement: (text: string) => void;
  addObjective: () => void;
  updateObjective: (id: string, text: string) => void;
  removeObjective: (id: string) => void;
  addScopeIncluded: () => void;
  updateScopeIncluded: (id: string, text: string) => void;
  removeScopeIncluded: (id: string) => void;
  addScopeExcluded: () => void;
  updateScopeExcluded: (id: string, text: string) => void;
  removeScopeExcluded: (id: string) => void;
  addAssumption: () => void;
  updateAssumption: (id: string, text: string) => void;
  removeAssumption: (id: string) => void;
  addDependency: () => void;
  updateDependency: (id: string, text: string) => void;
  removeDependency: (id: string) => void;
  addRestriction: () => void;
  updateRestriction: (id: string, text: string) => void;
  removeRestriction: (id: string) => void;

  // Step 3
  addRole: () => void;
  updateRole: (id: string, field: 'name' | 'objective', value: string) => void;
  removeRole: (id: string) => void;
  addStakeholder: () => void;
  updateStakeholder: (id: string, field: 'name' | 'description', value: string) => void;
  removeStakeholder: (id: string) => void;

  // Step 4
  setClarifyingQuestions: (questions: ClarifyingQuestion[]) => void;
  setAnswer: (questionId: string, selectedOptionIds: string[], freeText: string) => void;

  reset: () => void;
};

const initialState: State = {
  currentStep: WIZARD_STEPS.GENERAL,
  name: '',
  projectTypeId: '',
  languageId: '',
  description: '',
  importFile: null,
  problemStatement: '',
  objectives: [{ id: uid(), text: '' }],
  scopeIncluded: [{ id: uid(), text: '' }],
  scopeExcluded: [],
  assumptions: [],
  dependencies: [],
  restrictions: [],
  roles: [{ id: uid(), name: '', objective: '' }],
  stakeholders: [],
  clarifyingQuestions: [],
  clarifyingAnswers: [],
  errors: {},
};

export const useCreateProjectStore = create<State & Actions>((set) => ({
  ...initialState,

  goToStep: (step) => set({ currentStep: step, errors: {} }),
  nextStep: () =>
    set((s) => ({ currentStep: Math.min(s.currentStep + 1, WIZARD_STEPS.USERS_ROLES) as WizardStep, errors: {} })),
  prevStep: () =>
    set((s) => ({ currentStep: Math.max(s.currentStep - 1, WIZARD_STEPS.GENERAL) as WizardStep, errors: {} })),
  setErrors: (errors) => set({ errors }),
  clearErrors: () => set({ errors: {} }),

  // Step 1
  setName: (name) => set({ name }),
  setProjectTypeId: (projectTypeId) => set({ projectTypeId }),
  setLanguageId: (languageId) => set({ languageId }),
  setDescription: (description) => set({ description }),
  setImportFile: (importFile) => set({ importFile }),

  // Step 2
  setProblemStatement: (problemStatement) => set({ problemStatement }),

  addObjective: () => set((s) => ({ objectives: [...s.objectives, { id: uid(), text: '' }] })),
  updateObjective: (id, text) =>
    set((s) => ({ objectives: s.objectives.map((o) => (o.id === id ? { ...o, text } : o)) })),
  removeObjective: (id) => set((s) => ({ objectives: s.objectives.filter((o) => o.id !== id) })),

  addScopeIncluded: () => set((s) => ({ scopeIncluded: [...s.scopeIncluded, { id: uid(), text: '' }] })),
  updateScopeIncluded: (id, text) =>
    set((s) => ({ scopeIncluded: s.scopeIncluded.map((i) => (i.id === id ? { ...i, text } : i)) })),
  removeScopeIncluded: (id) => set((s) => ({ scopeIncluded: s.scopeIncluded.filter((i) => i.id !== id) })),

  addScopeExcluded: () => set((s) => ({ scopeExcluded: [...s.scopeExcluded, { id: uid(), text: '' }] })),
  updateScopeExcluded: (id, text) =>
    set((s) => ({ scopeExcluded: s.scopeExcluded.map((i) => (i.id === id ? { ...i, text } : i)) })),
  removeScopeExcluded: (id) => set((s) => ({ scopeExcluded: s.scopeExcluded.filter((i) => i.id !== id) })),

  addAssumption: () => set((s) => ({ assumptions: [...s.assumptions, { id: uid(), text: '' }] })),
  updateAssumption: (id, text) =>
    set((s) => ({ assumptions: s.assumptions.map((a) => (a.id === id ? { ...a, text } : a)) })),
  removeAssumption: (id) => set((s) => ({ assumptions: s.assumptions.filter((a) => a.id !== id) })),

  addDependency: () => set((s) => ({ dependencies: [...s.dependencies, { id: uid(), text: '' }] })),
  updateDependency: (id, text) =>
    set((s) => ({ dependencies: s.dependencies.map((d) => (d.id === id ? { ...d, text } : d)) })),
  removeDependency: (id) => set((s) => ({ dependencies: s.dependencies.filter((d) => d.id !== id) })),

  addRestriction: () => set((s) => ({ restrictions: [...s.restrictions, { id: uid(), text: '' }] })),
  updateRestriction: (id, text) =>
    set((s) => ({ restrictions: s.restrictions.map((r) => (r.id === id ? { ...r, text } : r)) })),
  removeRestriction: (id) => set((s) => ({ restrictions: s.restrictions.filter((r) => r.id !== id) })),

  // Step 3
  addRole: () => set((s) => ({ roles: [...s.roles, { id: uid(), name: '', objective: '' }] })),
  updateRole: (id, field, value) =>
    set((s) => ({ roles: s.roles.map((r) => (r.id === id ? { ...r, [field]: value } : r)) })),
  removeRole: (id) => set((s) => ({ roles: s.roles.filter((r) => r.id !== id) })),

  addStakeholder: () => set((s) => ({ stakeholders: [...s.stakeholders, { id: uid(), name: '', description: '' }] })),
  updateStakeholder: (id, field, value) =>
    set((s) => ({ stakeholders: s.stakeholders.map((sk) => (sk.id === id ? { ...sk, [field]: value } : sk)) })),
  removeStakeholder: (id) => set((s) => ({ stakeholders: s.stakeholders.filter((sk) => sk.id !== id) })),

  // Step 4
  setClarifyingQuestions: (clarifyingQuestions) =>
    set({
      clarifyingQuestions,
      clarifyingAnswers: clarifyingQuestions.map((q) => ({
        questionId: q.id,
        selectedOptionIds: [],
        freeText: '',
      })),
    }),
  setAnswer: (questionId, selectedOptionIds, freeText) =>
    set((s) => ({
      clarifyingAnswers: s.clarifyingAnswers.map((a) =>
        a.questionId === questionId ? { ...a, selectedOptionIds, freeText } : a,
      ),
    })),

  reset: () =>
    set({
      ...initialState,
      objectives: [{ id: uid(), text: '' }],
      scopeIncluded: [{ id: uid(), text: '' }],
      roles: [{ id: uid(), name: '', objective: '' }],
    }),
}));
