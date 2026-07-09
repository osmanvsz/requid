import type {
  BusinessRequirementQualityAttributeRecord,
  BusinessRequirementQualityRecord,
  ProjectBusinessRequirementRecord,
  ProjectRequirementRecord,
  ProjectRequirementSetQualityAttributeRecord,
  ProjectRequirementSetQualityRecord,
  ProjectWorkspaceData,
  RequirementQualityAttributeRecord,
  RequirementQualityRecord,
} from '#/components/project-workspace/types';
import { requirementRelationTypeCodeToLabel } from '#/lib/requirements';

export type ProjectExportFormat = 'pdf' | 'csv';

export type ProjectExportOptions = {
  includeQuality?: boolean;
};

const defaultProjectExportOptions: Required<ProjectExportOptions> = {
  includeQuality: true,
};

function resolveProjectExportOptions(options?: ProjectExportOptions): Required<ProjectExportOptions> {
  return { ...defaultProjectExportOptions, ...options };
}

type ExportRequirementRow = {
  rootModuleName: string;
  submoduleName: string;
  requirement: ProjectRequirementRecord;
};

type ExportQualityRecord =
  | RequirementQualityRecord
  | BusinessRequirementQualityRecord
  | ProjectRequirementSetQualityRecord;

type ExportQualityAttribute =
  | RequirementQualityAttributeRecord
  | BusinessRequirementQualityAttributeRecord
  | ProjectRequirementSetQualityAttributeRecord;

type PdfTextOptions = {
  font?: 'regular' | 'bold';
  size?: number;
  leading?: number;
  before?: number;
  after?: number;
  indent?: number;
  color?: string;
};

const PDF_PAGE_WIDTH = 612;
const PDF_PAGE_HEIGHT = 792;
const PDF_MARGIN_X = 48;
const PDF_MARGIN_TOP = 54;
const PDF_MARGIN_BOTTOM = 56;
const PDF_TEXT_WIDTH = PDF_PAGE_WIDTH - PDF_MARGIN_X * 2;

const CSV_BASE_HEADERS = [
  'Tipo de registro',
  'Modulo',
  'Submodulo',
  'Codigo',
  'Titulo',
  'Descripcion',
  'Tipo',
  'Nivel',
  'Prioridad',
  'Riesgo',
  'Dificultad',
  'Estado',
  'Version',
  'Deriva de',
  'Criterios de aceptacion',
  'Justificacion',
  'Categoria',
  'Fuente',
  'Alcances',
] as const;

const CSV_QUALITY_HEADERS = [
  'Calidad disponible',
  'Calidad estado',
  'Calidad puntaje',
  'Calidad aprueba',
  'Calidad actualizada',
  'Calidad vigente',
  'Calidad resumen',
  'Calidad atributos',
] as const;

const WIN_ANSI_EXTRA: Record<string, number> = {
  '\u20ac': 0x80,
  '\u201a': 0x82,
  '\u0192': 0x83,
  '\u201e': 0x84,
  '\u2026': 0x85,
  '\u2020': 0x86,
  '\u2021': 0x87,
  '\u02c6': 0x88,
  '\u2030': 0x89,
  '\u0160': 0x8a,
  '\u2039': 0x8b,
  '\u0152': 0x8c,
  '\u017d': 0x8e,
  '\u2018': 0x91,
  '\u2019': 0x92,
  '\u201c': 0x93,
  '\u201d': 0x94,
  '\u2022': 0x95,
  '\u2013': 0x96,
  '\u2014': 0x97,
  '\u02dc': 0x98,
  '\u2122': 0x99,
  '\u0161': 0x9a,
  '\u203a': 0x9b,
  '\u0153': 0x9c,
  '\u017e': 0x9e,
  '\u0178': 0x9f,
};

function normalizeText(value: string | null | undefined, fallback = '') {
  const text = value?.replace(/\s+/g, ' ').trim() ?? '';
  return text.length > 0 ? text : fallback;
}

function formatBoolean(value: boolean | null | undefined) {
  if (value == null) {
    return '';
  }

  return value ? 'Si' : 'No';
}

function formatScore(score: number | null) {
  if (score == null) {
    return '';
  }

  return Number.isInteger(score) ? `${score}/5` : `${score.toFixed(1)}/5`;
}

function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getBusinessRequirementStateLabel(state: ProjectBusinessRequirementRecord['state']) {
  switch (state) {
    case 'PROPOSED':
      return 'Propuesto';
    case 'IN_REVIEW':
      return 'En revision';
    case 'APPROVED':
      return 'Validado';
    case 'REJECTED':
      return 'Rechazado';
    default:
      return state;
  }
}

function getQualityAttributeLabel(attribute: string) {
  switch (attribute) {
    case 'NECESSARY':
      return 'Necesario';
    case 'APPROPRIATE':
      return 'Apropiado';
    case 'UNAMBIGUOUS':
      return 'No ambiguo';
    case 'COMPLETE':
      return 'Completo';
    case 'SINGULAR':
      return 'Singular';
    case 'FEASIBLE':
      return 'Factible';
    case 'VERIFIABLE':
      return 'Verificable';
    case 'VALIDATABLE':
      return 'Validable';
    case 'CORRECT':
      return 'Correcto';
    case 'CONFORMING':
      return 'Conforme';
    case 'CONSISTENT':
      return 'Consistente';
    case 'COMPREHENSIBLE':
      return 'Comprensible';
    case 'ABLE_TO_BE_VALIDATED':
      return 'Validable';
    default:
      return attribute;
  }
}

function formatQualityStatus(quality: ExportQualityRecord | null) {
  if (!quality) {
    return '';
  }

  if (quality.status === 'FAILED') {
    return 'Error';
  }

  if (quality.isPassing === true) {
    return 'Aprobado';
  }

  if (quality.isPassing === false) {
    return 'Con observaciones';
  }

  return 'Evaluado';
}

function hasStaleFlag(quality: ExportQualityRecord): quality is RequirementQualityRecord {
  return 'isStale' in quality;
}

function formatQualityAttributes(attributes: ExportQualityAttribute[]) {
  return attributes
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((attribute) => {
      const parts = [
        `${getQualityAttributeLabel(attribute.attribute)}: ${attribute.score}/5`,
        attribute.passed ? 'OK' : 'Observacion',
        normalizeText(attribute.message),
      ];

      if ('reason' in attribute && attribute.reason) {
        parts.push(`Motivo: ${normalizeText(attribute.reason)}`);
      }

      if ('recommendation' in attribute && attribute.recommendation) {
        parts.push(`Recomendacion: ${normalizeText(attribute.recommendation)}`);
      }

      return parts.filter(Boolean).join(' - ');
    })
    .join(' | ');
}

function qualityCsvCells(quality: ExportQualityRecord | null) {
  if (!quality) {
    return ['No', '', '', '', '', '', '', ''];
  }

  return [
    'Si',
    formatQualityStatus(quality),
    formatScore(quality.overallScore),
    formatBoolean(quality.isPassing),
    formatDateTime(quality.updatedAt),
    hasStaleFlag(quality) ? formatBoolean(!quality.isStale) : '',
    normalizeText(quality.summary),
    formatQualityAttributes(quality.attributes),
  ];
}

function escapeCsvField(value: string | number | null | undefined) {
  const text = String(value ?? '');
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function buildCsvRow(values: Array<string | number | null | undefined>) {
  return values.map(escapeCsvField).join(',');
}

export function getProjectRequirementExportRows(workspace: ProjectWorkspaceData): ExportRequirementRow[] {
  return workspace.rootModuleIds.flatMap((rootModuleId) => {
    const rootModule = workspace.modulesById[rootModuleId];

    return rootModule.childIds.flatMap((submoduleId) => {
      const submodule = workspace.modulesById[submoduleId];

      return submodule.requirementIds.map((requirementId) => ({
        rootModuleName: rootModule.name,
        submoduleName: submodule.name,
        requirement: workspace.requirementsById[requirementId],
      }));
    });
  });
}

export function buildProjectWorkspaceCsv(workspace: ProjectWorkspaceData, options?: ProjectExportOptions) {
  const { includeQuality } = resolveProjectExportOptions(options);
  const headers = includeQuality ? [...CSV_BASE_HEADERS, ...CSV_QUALITY_HEADERS] : [...CSV_BASE_HEADERS];
  const rows = [buildCsvRow(headers)];

  workspace.businessRequirementOrder.forEach((businessRequirementId) => {
    const businessRequirement = workspace.businessRequirementsById[businessRequirementId];

    const baseCells: Array<string | number | null | undefined> = [
      'Negocio',
      '',
      '',
      businessRequirement.code,
      businessRequirement.title ?? '',
      businessRequirement.description,
      '',
      '',
      businessRequirement.priority ?? '',
      businessRequirement.risk ?? '',
      '',
      getBusinessRequirementStateLabel(businessRequirement.state),
      businessRequirement.version,
      '',
      '',
      '',
      businessRequirement.categoryLabel ?? '',
      businessRequirement.sourceTypeLabel ?? '',
      businessRequirement.scopeLabels.join(' | '),
    ];

    rows.push(
      buildCsvRow(includeQuality ? [...baseCells, ...qualityCsvCells(businessRequirement.qualityAnalysis)] : baseCells),
    );
  });

  getProjectRequirementExportRows(workspace).forEach(({ rootModuleName, submoduleName, requirement }) => {
    const baseCells: Array<string | number | null | undefined> = [
      'Proyecto',
      rootModuleName,
      submoduleName,
      requirement.code,
      requirement.title,
      requirement.text,
      requirement.type,
      requirement.level,
      requirement.priority,
      requirement.risk,
      requirement.difficulty,
      requirement.status,
      requirement.version,
      [getRequirementDerivationLabel(workspace, requirement), getRequirementRelationsLabel(requirement)]
        .filter(Boolean)
        .join(' | '),
      requirement.acceptanceCriteria.map((criterion) => `${criterion.code}: ${criterion.text}`).join(' | '),
      requirement.justification,
      '',
      '',
      '',
    ];

    rows.push(
      buildCsvRow(includeQuality ? [...baseCells, ...qualityCsvCells(requirement.qualityAnalysis)] : baseCells),
    );
  });

  return rows.join('\r\n');
}

function createExportFilename(workspace: ProjectWorkspaceData, extension: 'csv' | 'pdf', now = new Date()) {
  const date = now.toISOString().slice(0, 10);
  const projectSlug = workspace.project.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return `${projectSlug || 'proyecto'}-requerimientos-${date}.${extension}`;
}

function getRequirementDerivationLabel(workspace: ProjectWorkspaceData, requirement: ProjectRequirementRecord) {
  if (requirement.derivedFromBusinessRequirementId) {
    const businessRequirementsById = workspace.businessRequirementsById as Partial<
      typeof workspace.businessRequirementsById
    >;
    const businessRequirement = businessRequirementsById[requirement.derivedFromBusinessRequirementId];
    return businessRequirement ? `${businessRequirement.code} ${businessRequirement.title}`.trim() : '';
  }

  if (requirement.parentRequirementId) {
    const requirementsById = workspace.requirementsById as Partial<typeof workspace.requirementsById>;
    const parentRequirement = requirementsById[requirement.parentRequirementId];
    return parentRequirement ? `${parentRequirement.code} ${parentRequirement.title}`.trim() : '';
  }

  return '';
}

function getRequirementRelationsLabel(requirement: ProjectRequirementRecord) {
  return requirement.relations
    .map((relation) =>
      `${requirementRelationTypeCodeToLabel(relation.type)}: ${relation.relatedRequirementCode ?? 'RQ'} ${relation.relatedRequirementTitle ?? ''}`.trim(),
    )
    .join(' | ');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function winAnsiHex(text: string) {
  const bytes = Array.from(text).map((character) => {
    const code = character.codePointAt(0) ?? 63;

    if (code <= 0x7f || (code >= 0xa0 && code <= 0xff)) {
      return code;
    }

    return WIN_ANSI_EXTRA[character] ?? 63;
  });

  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function colorCommand(color: string) {
  switch (color) {
    case 'muted':
      return '0.38 0.38 0.38 rg';
    case 'accent':
      return '0.16 0.16 0.16 rg';
    default:
      return '0 0 0 rg';
  }
}

function wrapText(text: string, maxChars: number) {
  const normalized = normalizeText(text, 'Sin informacion.');
  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  words.forEach((word) => {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }

      for (let index = 0; index < word.length; index += maxChars) {
        lines.push(word.slice(index, index + maxChars));
      }

      return;
    }

    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
      return;
    }

    current = next;
  });

  if (current) {
    lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

class PdfReportBuilder {
  private pages: string[][] = [];

  private currentPage: string[] = [];

  private y = PDF_PAGE_HEIGHT - PDF_MARGIN_TOP;

  constructor() {
    this.newPage();
  }

  addTitle(text: string) {
    this.addText(text, { font: 'bold', size: 20, leading: 25, after: 8, color: 'accent' });
  }

  addHeading(text: string) {
    this.ensureSpace(64);
    this.addRule(8, 12);
    this.addText(text, { font: 'bold', size: 15, leading: 19, after: 6, color: 'accent' });
  }

  addSubheading(text: string) {
    this.ensureSpace(44);
    this.addText(text, { font: 'bold', size: 12, leading: 16, before: 8, after: 2, color: 'accent' });
  }

  addParagraph(text: string, options: PdfTextOptions = {}) {
    this.addText(text, { size: 9.5, leading: 13, color: 'muted', ...options });
  }

  addListItem(text: string, indent = 12) {
    this.addText(`- ${text}`, {
      size: 8.5,
      leading: 11.5,
      indent,
      color: 'muted',
    });
  }

  addRule(before = 0, after = 0) {
    if (before) {
      this.y -= before;
    }

    this.ensureSpace(12);
    this.currentPage.push(
      `0.78 0.78 0.78 RG 0.5 w ${PDF_MARGIN_X} ${this.y.toFixed(2)} m 564 ${this.y.toFixed(2)} l S`,
    );
    this.y -= after;
  }

  build(projectName: string) {
    if (this.currentPage.length > 0) {
      this.pages.push(this.currentPage);
      this.currentPage = [];
    }

    const pageCount = this.pages.length;
    const pageContents = this.pages.map((page, pageIndex) => {
      const footer = [
        '0.55 0.55 0.55 rg',
        `BT /F1 8 Tf ${PDF_MARGIN_X} 32 Td <${winAnsiHex(projectName)}> Tj ET`,
        `BT /F1 8 Tf ${PDF_MARGIN_X} 20 Td <${winAnsiHex(`Pagina ${pageIndex + 1} de ${pageCount}`)}> Tj ET`,
      ];

      return [...page, ...footer].join('\n');
    });

    return writePdf(pageContents);
  }

  private addText(text: string, options: PdfTextOptions = {}) {
    const font = options.font ?? 'regular';
    const size = options.size ?? 10;
    const leading = options.leading ?? size + 3;
    const indent = options.indent ?? 0;
    const maxChars = Math.max(18, Math.floor((PDF_TEXT_WIDTH - indent) / (size * (font === 'bold' ? 0.55 : 0.5))));

    if (options.before) {
      this.y -= options.before;
    }

    wrapText(text, maxChars).forEach((line) => {
      this.ensureSpace(leading);
      this.currentPage.push(
        `${colorCommand(options.color ?? 'default')} BT /${font === 'bold' ? 'F2' : 'F1'} ${size} Tf ${(
          PDF_MARGIN_X + indent
        ).toFixed(2)} ${this.y.toFixed(2)} Td <${winAnsiHex(line)}> Tj ET`,
      );
      this.y -= leading;
    });

    if (options.after) {
      this.y -= options.after;
    }
  }

  private ensureSpace(height: number) {
    if (this.y - height >= PDF_MARGIN_BOTTOM) {
      return;
    }

    this.newPage();
  }

  private newPage() {
    if (this.currentPage.length > 0) {
      this.pages.push(this.currentPage);
    }

    this.currentPage = [];
    this.y = PDF_PAGE_HEIGHT - PDF_MARGIN_TOP;
  }
}

function writePdf(pageContents: string[]) {
  const objects: Array<{ id: number; body: string }> = [];
  const addObject = (body: string) => {
    const id = objects.length + 1;
    objects.push({ id, body });
    return id;
  };

  const catalogId = addObject('');
  const pagesId = addObject('');
  const fontRegularId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );
  const pageIds: number[] = [];

  pageContents.forEach((content) => {
    const contentId = addObject(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const pageId = addObject(
      [
        '<< /Type /Page',
        `/Parent ${pagesId} 0 R`,
        `/MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}]`,
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >>`,
        `/Contents ${contentId} 0 R`,
        '>>',
      ].join(' '),
    );
    pageIds.push(pageId);
  });

  objects[catalogId - 1] = {
    id: catalogId,
    body: `<< /Type /Catalog /Pages ${pagesId} 0 R >>`,
  };
  objects[pagesId - 1] = {
    id: pagesId,
    body: `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`,
  };

  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  objects.forEach((object) => {
    offsets[object.id] = pdf.length;
    pdf += `${object.id} 0 obj\n${object.body}\nendobj\n`;
  });

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${offsets[index].toString().padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\n`;
  pdf += `startxref\n${xrefStart}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

function addQualityToPdf(pdf: PdfReportBuilder, quality: ExportQualityRecord | null, fallbackSummary = '') {
  if (!quality) {
    pdf.addParagraph(fallbackSummary || 'Analisis de calidad no disponible.', { size: 8.5 });
    return;
  }

  pdf.addParagraph(
    [
      `Calidad: ${formatQualityStatus(quality)}`,
      `Puntaje: ${formatScore(quality.overallScore) || 'N/A'}`,
      `Aprueba: ${formatBoolean(quality.isPassing) || 'N/A'}`,
      hasStaleFlag(quality) ? `Vigente: ${formatBoolean(!quality.isStale) || 'N/A'}` : '',
      `Actualizado: ${formatDateTime(quality.updatedAt) || 'N/A'}`,
    ]
      .filter(Boolean)
      .join(' | '),
    { size: 8.5, leading: 11.5 },
  );

  if (quality.summary) {
    pdf.addParagraph(quality.summary, { size: 8.5, leading: 11.5 });
  }

  quality.attributes
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .forEach((attribute) => {
      pdf.addListItem(
        `${getQualityAttributeLabel(attribute.attribute)} (${attribute.score}/5): ${normalizeText(attribute.message)}`,
      );

      if ('reason' in attribute && attribute.reason) {
        pdf.addListItem(`Motivo: ${normalizeText(attribute.reason)}`, 24);
      }

      if ('recommendation' in attribute && attribute.recommendation) {
        pdf.addListItem(`Recomendacion: ${normalizeText(attribute.recommendation)}`, 24);
      }
    });
}

function addBusinessRequirementToPdf(
  pdf: PdfReportBuilder,
  requirement: ProjectBusinessRequirementRecord,
  includeQuality: boolean,
) {
  pdf.addSubheading(`${requirement.code} - ${normalizeText(requirement.title, 'Sin titulo')}`);
  pdf.addParagraph(requirement.description, { size: 9.5, leading: 13 });
  pdf.addParagraph(
    [
      `Estado: ${getBusinessRequirementStateLabel(requirement.state)}`,
      `Prioridad: ${requirement.priority ?? 'N/A'}`,
      `Riesgo: ${requirement.risk ?? 'N/A'}`,
      `Categoria: ${requirement.categoryLabel ?? 'N/A'}`,
      `Fuente: ${requirement.sourceTypeLabel ?? 'N/A'}`,
      requirement.scopeLabels.length > 0 ? `Alcances: ${requirement.scopeLabels.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' | '),
    { size: 8.5, leading: 11.5 },
  );
  if (includeQuality) {
    addQualityToPdf(pdf, requirement.qualityAnalysis);
  }
}

function addProjectRequirementToPdf(
  pdf: PdfReportBuilder,
  requirement: ProjectRequirementRecord,
  workspace: ProjectWorkspaceData,
  includeQuality: boolean,
) {
  const derivationLabel = getRequirementDerivationLabel(workspace, requirement);
  const relationsLabel = getRequirementRelationsLabel(requirement);

  pdf.addSubheading(`${requirement.code} - ${normalizeText(requirement.title, 'Sin titulo')}`);
  pdf.addParagraph(requirement.text, { size: 9.5, leading: 13 });
  pdf.addParagraph(
    [
      `Tipo: ${requirement.type}`,
      `Nivel: ${requirement.level}`,
      `Estado: ${requirement.status}`,
      `Prioridad: ${requirement.priority}`,
      `Riesgo: ${requirement.risk}`,
      `Dificultad: ${requirement.difficulty}`,
      `Version: ${requirement.version}`,
      derivationLabel ? `Deriva de: ${derivationLabel}` : '',
      relationsLabel ? `Relaciones: ${relationsLabel}` : '',
    ]
      .filter(Boolean)
      .join(' | '),
    { size: 8.5, leading: 11.5 },
  );

  if (requirement.acceptanceCriteria.length > 0) {
    pdf.addParagraph('Criterios de aceptacion', { font: 'bold', size: 8.5, leading: 11.5, before: 3 });
    requirement.acceptanceCriteria.forEach((criterion) => {
      pdf.addListItem(`${criterion.code}: ${criterion.text}`);
    });
  }

  if (requirement.justification) {
    pdf.addParagraph(`Justificacion: ${requirement.justification}`, { size: 8.5, leading: 11.5, before: 3 });
  }

  if (includeQuality) {
    addQualityToPdf(pdf, requirement.qualityAnalysis, requirement.qualityStatus.summary);
  }
}

export function buildProjectWorkspacePdfBytes(
  workspace: ProjectWorkspaceData,
  now = new Date(),
  options?: ProjectExportOptions,
) {
  const { includeQuality } = resolveProjectExportOptions(options);
  const pdf = new PdfReportBuilder();
  const requirementRows = getProjectRequirementExportRows(workspace);
  const generatedAt = now.toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  pdf.addTitle('Exportacion de requerimientos');
  pdf.addParagraph(`Proyecto: ${workspace.project.name}`, { font: 'bold', color: 'accent', size: 11, leading: 15 });
  pdf.addParagraph(`Generado: ${generatedAt}`, { size: 9, leading: 12 });
  pdf.addParagraph(
    [
      `${workspace.businessRequirementOrder.length} requerimientos de negocio`,
      `${requirementRows.length} requerimientos de proyecto`,
      `${workspace.rootModuleIds.length} modulos raiz`,
    ].join(' | '),
    { size: 9, leading: 12 },
  );

  if (workspace.overview.description) {
    pdf.addSubheading('Descripcion');
    pdf.addParagraph(workspace.overview.description);
  }

  if (workspace.overview.problemStatement) {
    pdf.addSubheading('Problema');
    pdf.addParagraph(workspace.overview.problemStatement);
  }

  if (includeQuality) {
    pdf.addHeading('Analisis global de calidad');
    addQualityToPdf(pdf, workspace.requirementSetQualityAnalysis, 'No hay analisis global del conjunto disponible.');
  }

  if (workspace.businessRequirementOrder.length > 0) {
    pdf.addHeading('Requerimientos de negocio');
    workspace.businessRequirementOrder.forEach((businessRequirementId) => {
      addBusinessRequirementToPdf(pdf, workspace.businessRequirementsById[businessRequirementId], includeQuality);
    });
  }

  pdf.addHeading('Requerimientos por modulo');
  workspace.rootModuleIds.forEach((rootModuleId) => {
    const rootModule = workspace.modulesById[rootModuleId];
    pdf.addHeading(rootModule.name);

    if (rootModule.description) {
      pdf.addParagraph(rootModule.description);
    }

    rootModule.childIds.forEach((submoduleId) => {
      const submodule = workspace.modulesById[submoduleId];
      pdf.addSubheading(submodule.name);

      if (submodule.description) {
        pdf.addParagraph(submodule.description);
      }

      if (submodule.requirementIds.length === 0) {
        pdf.addParagraph('Sin requerimientos en este submodulo.', { size: 8.5 });
        return;
      }

      submodule.requirementIds.forEach((requirementId) => {
        addProjectRequirementToPdf(pdf, workspace.requirementsById[requirementId], workspace, includeQuality);
      });
    });
  });

  return pdf.build(workspace.project.name);
}

export function downloadProjectWorkspaceCsv(
  workspace: ProjectWorkspaceData,
  now = new Date(),
  options?: ProjectExportOptions,
) {
  const csv = buildProjectWorkspaceCsv(workspace, options);
  downloadBlob(
    new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }),
    createExportFilename(workspace, 'csv', now),
  );
}

export function downloadProjectWorkspacePdf(
  workspace: ProjectWorkspaceData,
  now = new Date(),
  options?: ProjectExportOptions,
) {
  const pdfBytes = buildProjectWorkspacePdfBytes(workspace, now, options);
  downloadBlob(new Blob([pdfBytes], { type: 'application/pdf' }), createExportFilename(workspace, 'pdf', now));
}
