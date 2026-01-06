import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/modals/ConfirmationDialog";
import { Trash2, Shield, User, Mail, Calendar } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

interface UserProfile {
    id: string;
    full_name: string | null;
    email: string | null;
    role: string | null;
    created_at: string;
    last_sign_in_at: string | null;
}

export default function AdminPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [isAdmin, setIsAdmin] = useState(false);
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        const checkAdminAndFetchUsers = async () => {
            if (!user) {
                navigate("/login");
                return;
            }

            // 1. Verificar se o usuário é admin
            const { data: profile, error: profileError } = await supabase
                .from("profiles")
                .select("role")
                .eq("id", user.id)
                .single();

            if (profileError || profile?.role !== "admin") {
                toast.error("Acesso negado.");
                navigate("/");
                return;
            }

            setIsAdmin(true);

            // 2. Se for admin, buscar todos os usuários
            const { data: allUsers, error: usersError } = await supabase
                .from("profiles")
                .select("id, full_name, email, role, created_at, last_sign_in_at");

            if (usersError) {
                toast.error("Erro ao carregar usuários.");
                console.error(usersError);
            } else {
                setUsers(allUsers as UserProfile[]);
            }
            setLoading(false);
        };

        checkAdminAndFetchUsers();
    }, [user, navigate]);

    const handleDeleteClick = (user: UserProfile) => {
        setUserToDelete(user);
    };

    const confirmDelete = async () => {
        if (!userToDelete) return;

        setIsDeleting(true);
        try {
            const { error } = await supabase.rpc("delete_user_by_admin", {
                target_user_id: userToDelete.id,
            });

            if (error) {
                throw error;
            }

            toast.success(`Usuário ${userToDelete.full_name || userToDelete.email} excluído com sucesso.`);
            setUsers(users.filter((u) => u.id !== userToDelete.id));
            setUserToDelete(null);
        } catch (error: any) {
            console.error("Erro ao deletar usuário:", error);
            toast.error(`Erro ao deletar: ${error.message}`);
        } finally {
            setIsDeleting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        );
    }

    if (!isAdmin) {
        return null; // Ou uma mensagem de acesso negado
    }

    const formatDate = (dateString: string | null) => {
        if (!dateString) return "Nunca";
        return format(parseISO(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
    };

    return (
        <div className="space-y-6">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                Painel Administrativo
            </h1>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Shield className="h-5 w-5" />
                        Gerenciamento de Usuários
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Usuário</TableHead>
                                    <TableHead>Email</TableHead>
                                    <TableHead>Criado em</TableHead>
                                    <TableHead>Último Login</TableHead>
                                    <TableHead className="text-right">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {users.map((u) => (
                                    <TableRow key={u.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <User className="h-4 w-4 text-muted-foreground" />
                                                <span className="font-medium">{u.full_name || "Não informado"}</span>
                                                {u.role === 'admin' && <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full">Admin</span>}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Mail className="h-4 w-4 text-muted-foreground" />
                                                {u.email}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                                {formatDate(u.created_at)}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                                {formatDate(u.last_sign_in_at)}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => handleDeleteClick(u)}
                                                disabled={u.id === user?.id || u.role === 'admin'}
                                                title={u.id === user?.id || u.role === 'admin' ? "Não é possível excluir um admin ou a si mesmo" : "Excluir usuário"}
                                            >
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <ConfirmationDialog
                isOpen={!!userToDelete}
                onOpenChange={(open) => !open && setUserToDelete(null)}
                title="Confirmar Exclusão"
                description={
                    <span>
                        Tem certeza que deseja excluir o usuário <strong>{userToDelete?.full_name || userToDelete?.email}</strong>?
                        Todos os seus dados (lançamentos, orçamentos, etc.) serão removidos permanentemente.
                        Esta ação não pode ser desfeita.
                    </span>
                }
                onConfirm={confirmDelete}
                isConfirming={isDeleting}
                confirmText={isDeleting ? "Excluindo..." : "Sim, excluir usuário"}
                variant="destructive"
            />
        </div>
    );
}