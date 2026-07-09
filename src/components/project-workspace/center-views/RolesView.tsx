import { useState } from 'react';
import { MoreHorizontal, PlusIcon, Trash } from 'lucide-react';

import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { ListSectionLayout } from '../ListSectionLayout';
import type { ProjectWorkspaceCenterProps } from '../ProjectWorkspaceCenter';
import {
  useCreateProjectRoleMutation,
  useDeleteProjectRoleMutation,
  useProjectRolesQuery,
} from '#/hooks/project-workspace/use-workspace-persistence';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#/components/ui/alert-dialog';
import { Button } from '#/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '#/components/ui/dropdown-menu';
import { Input } from '#/components/ui/input';
import { Skeleton } from '#/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { Textarea } from '#/components/ui/textarea';

export default function RolesView({
  searchIndex: _searchIndex,
}: {
  searchIndex: ProjectWorkspaceCenterProps['searchIndex'];
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleObjective, setNewRoleObjective] = useState('');
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const selectedRoleId = useProjectWorkspaceStore((state) => state.selectedRoleId);
  const selectRole = useProjectWorkspaceStore((state) => state.selectRole);
  const projectId = workspace.project.id;
  const rolesQuery = useProjectRolesQuery(projectId);
  const createProjectRole = useCreateProjectRoleMutation(projectId);
  const deleteProjectRole = useDeleteProjectRoleMutation(projectId);

  const items = workspace.roleOrder.map((id) => workspace.rolesById[id]).filter(Boolean);

  async function handleCreateRole() {
    await createProjectRole.mutateAsync({
      name: newRoleName,
      objective: newRoleObjective,
    });
    setNewRoleName('');
    setNewRoleObjective('');
    setCreateOpen(false);
  }

  return (
    <ListSectionLayout
      title="Roles"
      description="Participantes clave del proyecto y la responsabilidad funcional esperada para cada uno."
      emptyTitle="Sin roles para mostrar"
      emptyDescription="Agrega el primer rol del proyecto para empezar a documentar responsabilidades."
      listClassName="gap-0"
    >
      {rolesQuery.isLoading && workspace.roleOrder.length === 0 ? (
        Array.from({ length: 4 }).map((_, index) => (
          <div key={`role-skeleton-${index}`} className="rounded-xl border p-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="mt-3 h-14 w-full" />
          </div>
        ))
      ) : items.length > 0 ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {items.length} {items.length === 1 ? 'rol' : 'roles'}
            </p>
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="ghost">
                  <PlusIcon data-icon="inline-start" />
                  Nuevo rol
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Agregar rol</DialogTitle>
                  <DialogDescription>Registra un nuevo rol participante del proyecto.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-2">
                  <Input
                    placeholder="Nombre del rol"
                    value={newRoleName}
                    onChange={(event) => setNewRoleName(event.target.value)}
                  />
                  <Textarea
                    rows={5}
                    placeholder="Descripción del rol"
                    value={newRoleObjective}
                    onChange={(event) => setNewRoleObjective(event.target.value)}
                  />
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createProjectRole.isPending}>
                    Cancelar
                  </Button>
                  <Button
                    onClick={() => {
                      handleCreateRole().catch(() => undefined);
                    }}
                    disabled={createProjectRole.isPending}
                  >
                    Crear rol
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-0 max-w-52 align-top">Rol</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow
                  key={item.id}
                  data-state={selectedRoleId === item.id ? 'selected' : undefined}
                  className="cursor-pointer"
                  onClick={() => selectRole(item.id)}
                >
                  <TableCell className="max-w-52 w-52 align-top font-medium whitespace-normal wrap-break-word">
                    {item.name}
                  </TableCell>
                  <TableCell className="max-w-xl align-top whitespace-normal text-muted-foreground">
                    {item.objective}
                  </TableCell>
                  <TableCell className="text-right">
                    <AlertDialog>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <MoreHorizontal />
                            <span className="sr-only">Abrir menú</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <AlertDialogTrigger asChild>
                            <DropdownMenuItem variant="destructive" onSelect={(event) => event.preventDefault()}>
                              <Trash className="size-4" />
                              Eliminar
                            </DropdownMenuItem>
                          </AlertDialogTrigger>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Eliminar rol</AlertDialogTitle>
                          <AlertDialogDescription>Esta acción quitará el rol del proyecto.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => {
                              deleteProjectRole.mutate(item.id);
                            }}
                          >
                            Eliminar
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      ) : (
        []
      )}
    </ListSectionLayout>
  );
}
