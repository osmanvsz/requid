import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

const languages = [
  { code: 'es', name: 'Spanish', nativeName: 'Español', sortOrder: 1 },
  { code: 'en', name: 'English', nativeName: 'English', sortOrder: 2 },
];

const projectTypes = [
  {
    code: 'WEB_APP',
    name: 'Aplicación web',
    description: 'Producto accesible desde navegador con interfaz web.',
    sortOrder: 1,
  },
  {
    code: 'MOBILE_APP',
    name: 'Aplicación móvil',
    description: 'Producto orientado a dispositivos moviles.',
    sortOrder: 2,
  },
  {
    code: 'API_SERVICE',
    name: 'API o servicio',
    description: 'Backend o servicio expuesto por interfaces programaticas.',
    sortOrder: 3,
  },
  {
    code: 'DESKTOP_APP',
    name: 'Aplicación de escritorio',
    description: 'Software instalado localmente en equipos de usuario.',
    sortOrder: 4,
  },
  {
    code: 'INTERNAL_SYSTEM',
    name: 'Sistema interno',
    description: 'Sistema de apoyo para operacion interna u organizacional.',
    sortOrder: 5,
  },
];

const requirementSourceTypes = [
  {
    code: 'STAKEHOLDER',
    name: 'Stakeholder',
    description: 'Requerimiento originado directamente por una persona interesada.',
    sortOrder: 1,
  },
  {
    code: 'INTERVIEW',
    name: 'Entrevista',
    description: 'Información obtenida mediante entrevista o levantamiento.',
    sortOrder: 2,
  },
  {
    code: 'WORKSHOP',
    name: 'Taller',
    description: 'Hallazgo derivado de una sesión grupal de trabajo.',
    sortOrder: 3,
  },
  {
    code: 'DOCUMENT',
    name: 'Documento',
    description: 'Necesidad identificada en un documento o referencia formal.',
    sortOrder: 4,
  },
  {
    code: 'REGULATION',
    name: 'Normativa',
    description: 'Restricción o necesidad de cumplimiento normativo.',
    sortOrder: 5,
  },
  {
    code: 'OBSERVATION',
    name: 'Observación',
    description: 'Necesidad detectada por observación del proceso actual.',
    sortOrder: 6,
  },
];

const businessRequirementCategories = [
  {
    code: 'BUSINESS_OBJECTIVE',
    name: 'Objetivo de negocio',
    description: 'Expresa una meta que el sistema debe ayudar a lograr.',
    sortOrder: 1,
  },
  {
    code: 'PROBLEM_TO_SOLVE',
    name: 'Problema a resolver',
    description: 'Describe una carencia o dolor actual.',
    sortOrder: 2,
  },
  {
    code: 'BUSINESS_RULE',
    name: 'Regla de negocio',
    description: 'Política, condición o norma que el sistema debe respetar.',
    sortOrder: 3,
  },
  {
    code: 'BUSINESS_PROCESS',
    name: 'Proceso de negocio',
    description: 'Necesidad ligada a un flujo de trabajo o procedimiento.',
    sortOrder: 4,
  },
  {
    code: 'INFORMATION_OR_REPORTING',
    name: 'Información o reporte',
    description: 'Necesidad de consultar, registrar o explotar información.',
    sortOrder: 5,
  },
  {
    code: 'COMPLIANCE',
    name: 'Cumplimiento',
    description: 'Obligación legal, normativa o institucional.',
    sortOrder: 6,
  },
  {
    code: 'BUSINESS_CONSTRAINT',
    name: 'Restricción de negocio',
    description: 'Límite de presupuesto, tiempo, operación o recursos.',
    sortOrder: 7,
  },
  {
    code: 'STAKEHOLDER_OR_USER',
    name: 'Stakeholder o usuario',
    description: 'Necesidad específica de un actor relevante.',
    sortOrder: 8,
  },
  {
    code: 'TRACEABILITY_OR_CONTROL',
    name: 'Trazabilidad o control',
    description: 'Necesidad de seguimiento, auditoría o visibilidad.',
    sortOrder: 9,
  },
  {
    code: 'SERVICE_QUALITY',
    name: 'Calidad de servicio',
    description: 'Expectativa de rapidez, confiabilidad o disponibilidad desde negocio.',
    sortOrder: 10,
  },
];

async function main() {
  console.log('Seeding base catalogs...');

  for (const language of languages) {
    await prisma.language.upsert({
      where: { code: language.code },
      update: language,
      create: language,
    });
  }

  for (const projectType of projectTypes) {
    await prisma.projectType.upsert({
      where: { code: projectType.code },
      update: projectType,
      create: projectType,
    });
  }

  for (const sourceType of requirementSourceTypes) {
    await prisma.requirementSourceType.upsert({
      where: { code: sourceType.code },
      update: sourceType,
      create: sourceType,
    });
  }

  for (const category of businessRequirementCategories) {
    await prisma.businessRequirementCategory.upsert({
      where: { code: category.code },
      update: category,
      create: category,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('Error while seeding the database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
