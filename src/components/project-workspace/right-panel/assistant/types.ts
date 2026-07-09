export type ChangeStatus = 'PENDING' | 'APPLIED' | 'UNDONE' | 'REJECTED' | 'FAILED' | 'SKIPPED';
export type ProposalStatus =
  | 'PENDING'
  | 'PARTIALLY_APPLIED'
  | 'PARTIALLY_UNDONE'
  | 'APPLIED'
  | 'UNDONE'
  | 'REJECTED'
  | 'FAILED';
export type ClarificationStatus = 'PENDING' | 'ANSWERED' | 'DISMISSED';

export type AssistantClarificationOption = {
  id: string;
  label: string;
};

export type AssistantClarificationQuestion = {
  id: string;
  label: string;
  helpText: string | null;
  kind: 'text' | 'singleChoice' | 'multiChoice';
  required: boolean;
  options: AssistantClarificationOption[];
};

export type AssistantClarificationAnswer = {
  questionId: string;
  text: string | null;
  optionIds: string[];
};

export type AssistantClarification = {
  id: string;
  assistantMessageId: string | null;
  status: ClarificationStatus;
  title: string;
  summary: string;
  questions: AssistantClarificationQuestion[];
  answers: AssistantClarificationAnswer[] | null;
  createdAt: string;
  updatedAt: string;
};

export type AssistantUserMessageStatus = 'PENDING_RESPONSE' | 'COMPLETED' | 'FAILED';

export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  proposalIds: string[];
  status: AssistantUserMessageStatus | 'COMPLETED';
  errorMessage: string | null;
};

export type AssistantProposalChange = {
  id: string;
  sequence: number;
  status: ChangeStatus;
  operationType: string;
  entityType: string;
  entityId: string | null;
  title: string;
  summary: string;
  operation: unknown;
  before: unknown;
  after: unknown;
  dependsOnChangeIds: string[];
  error: string | null;
};

export type AssistantProposal = {
  id: string;
  assistantMessageId: string | null;
  title: string;
  summary: string;
  status: ProposalStatus;
  createdAt: string;
  updatedAt: string;
  changes: AssistantProposalChange[];
};

export type AssistantState = {
  threadId: string;
  messages: AssistantMessage[];
  proposals: AssistantProposal[];
  pendingClarification: AssistantClarification | null;
};

export const changeStatusLabels: Record<ChangeStatus, string> = {
  PENDING: 'Pendiente',
  APPLIED: 'Aplicado',
  UNDONE: 'Deshecho',
  REJECTED: 'Rechazado',
  FAILED: 'Falló',
  SKIPPED: 'Omitido',
};

export const proposalStatusLabels: Record<ProposalStatus, string> = {
  PENDING: 'Pendiente',
  PARTIALLY_APPLIED: 'Parcial',
  PARTIALLY_UNDONE: 'Parcialmente deshecha',
  APPLIED: 'Aplicada',
  UNDONE: 'Deshecha',
  REJECTED: 'Rechazada',
  FAILED: 'Con errores',
};
