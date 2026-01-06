import { useEffect, useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription
} from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/lib/supabase";
import { ConfirmationDialog } from "@/components/modals/ConfirmationDialog";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { format, addDays, addYears, formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Shield, Calendar, Ban, CheckCircle, Clock, Trash2, Send, MessageSquareX, CheckSquare, XSquare, BarChart2, Loader2, ChevronLeft, ChevronRight, Search, ArrowUpDown } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type SubscriptionStatus = "pending" | "trial" | "active" | "expired" | "blocked" | "canceled";

interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: "user" | "admin";
  subscription_status: SubscriptionStatus;
  access_expires_at: string | null;
  last_sign_in_at: string | null;
  created_at: string;
}

interface Feedback {
  id: string;
  reasons: string[];
  comment: string | null;
  created_at: string;
  profiles: {
    email: string;
    full_name: string;
  };
}

export default function Admin() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const itemsPerPage = 10;

  // Estados de Seleção de Feedback
  const [selectedFeedbackIds, setSelectedFeedbackIds] = useState<string[]>([]);
  const [deleteQuantity, setDeleteQuantity] = useState<string>("10");

  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [showCleanDialog, setShowCleanDialog] = useState(false);

  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  // Resetar para página 1 se a lista de usuários mudar (ex: filtro ou exclusão)
  useEffect(() => {
    setCurrentPage(1);
  }, [users.length, searchTerm, sortOrder]);

  // Lógica de Filtro
  const filteredUsers = users.filter(user =>
    (user.full_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (user.email || "").toLowerCase().includes(searchTerm.toLowerCase())
  ).sort((a, b) => {
    const dateA = new Date(a.created_at).getTime();
    const dateB = new Date(b.created_at).getTime();
    return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
  });

  // Lógica de Paginação
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedUsers = filteredUsers.slice(startIndex, startIndex + itemsPerPage);

  const dailyNewUsers = useMemo(() => {
    if (!users || users.length === 0) return [];

    const counts = users.reduce((acc, user) => {
      const dateKey = format(parseISO(user.created_at), 'yyyy-MM-dd');
      acc[dateKey] = (acc[dateKey] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const sortedDates = Object.keys(counts).sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime()
    );

    // Pega os últimos 30 dias com atividade para um gráfico mais limpo
    const last30DaysOfActivity = sortedDates.slice(-30);

    return last30DaysOfActivity.map(date => ({
      date: format(parseISO(date), 'dd/MM', { locale: ptBR }),
      'Novos Usuários': counts[date],
    }));
  }, [users]);

  const loadData = async () => {
    setLoading(true);

    // 1. Carregar Usuários
    const { data: usersData, error: usersError } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (usersError) {
      toast.error("Erro ao carregar usuários");
      console.error(usersError);
    } else {
      setUsers(usersData as unknown as UserProfile[]);
    }

    // 2. Carregar Feedbacks
    const { data: feedbackData, error: feedbackError } = await supabase
      .from("cancellation_feedback")
      .select(`
        *,
        profiles (email, full_name)
      `)
      .order("created_at", { ascending: false });

    if (feedbackError) {
      console.error("Erro ao carregar feedbacks:", feedbackError);
    }

    if (feedbackData) {
      setFeedbacks(feedbackData as unknown as Feedback[]);
    }

    setLoading(false);
  };

  // --- Lógica de Seleção e Exclusão de Feedback ---

  const toggleFeedbackSelection = (id: string) => {
    setSelectedFeedbackIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFeedbacks = () => {
    if (selectedFeedbackIds.length === feedbacks.length) {
      setSelectedFeedbackIds([]);
    } else {
      setSelectedFeedbackIds(feedbacks.map(f => f.id));
    }
  };

  const handleDeleteSelectedFeedbacks = async () => {
    if (selectedFeedbackIds.length === 0) return;

    const { error } = await supabase
      .from("cancellation_feedback")
      .delete()
      .in("id", selectedFeedbackIds);

    if (error) {
      toast.error("Erro ao excluir feedbacks");
      console.error(error);
    } else {
      toast.success(`${selectedFeedbackIds.length} registros excluídos.`);
      setSelectedFeedbackIds([]);
      loadData();
    }
  };

  const handleDeleteOldestFeedbacks = async () => {
    const qty = parseInt(deleteQuantity);
    if (isNaN(qty) || qty <= 0) {
      toast.error("Quantidade inválida");
      return;
    }

    // Busca os IDs dos X mais antigos
    const { data: oldestData, error: fetchError } = await supabase
      .from("cancellation_feedback")
      .select("id")
      .order("created_at", { ascending: true }) // Mais antigos primeiro
      .limit(qty);

    if (fetchError || !oldestData) {
      toast.error("Erro ao buscar registros antigos");
      return;
    }

    const idsToDelete = oldestData.map(f => f.id);

    if (idsToDelete.length === 0) {
      toast.info("Nenhum registro para excluir.");
      return;
    }

    const { error: deleteError } = await supabase
      .from("cancellation_feedback")
      .delete()
      .in("id", idsToDelete);

    if (deleteError) {
      toast.error("Erro ao excluir registros");
    } else {
      toast.success(`${idsToDelete.length} registros antigos excluídos.`);
      loadData();
    }
  };

  // --- Fim da Lógica de Feedback ---

  const handleOpenManage = (user: UserProfile) => {
    setSelectedUser(user);
    setIsDialogOpen(true);
  };

  const updateUserStatus = async (userId: string, status: SubscriptionStatus, daysToAdd: number | null) => {
    let expiresAt = selectedUser?.access_expires_at;

    if (daysToAdd !== null) {
      const dateBase = new Date();
      expiresAt = daysToAdd === 9999
        ? addYears(dateBase, 100).toISOString()
        : addDays(dateBase, daysToAdd).toISOString();
    }

    const { error } = await supabase
      .from("profiles")
      .update({
        subscription_status: status,
        access_expires_at: expiresAt
      })
      .eq("id", userId);

    if (error) {
      toast.error("Erro ao atualizar usuário");
      console.error(error);
    } else {
      toast.success("Usuário atualizado com sucesso!");
      setIsDialogOpen(false);
      loadData();
    }
  };

  const handleCleanInactiveUsers = async () => {
    const { error } = await supabase.rpc('delete_inactive_users');

    if (error) {
      toast.error("Erro ao limpar usuários inativos");
      console.error(error);
    } else {
      toast.success("Limpeza concluída com sucesso!");
      loadData();
    }
    setShowCleanDialog(false);
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeletingUser(true);
    try {
      const { error } = await supabase.rpc('delete_user_by_admin', {
        target_user_id: userToDelete.id
      });

      if (error) throw error;

      toast.success("Usuário e todos os dados foram excluídos.");

      // Remove da lista local
      setUsers(users.filter(u => u.id !== userToDelete.id));

      // Se o usuário excluído estava com o modal de gerenciamento aberto, fecha-o
      if (selectedUser?.id === userToDelete.id) {
        setIsDialogOpen(false);
        setSelectedUser(null);
      }

      setUserToDelete(null);
    } catch (error: any) {
      console.error("Erro ao excluir usuário:", error);
      toast.error(`Erro ao excluir: ${error.message}`);
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementTitle.trim() || !announcementMessage.trim()) {
      toast.error("Preencha título e mensagem");
      return;
    }

    setIsSending(true);
    const { error } = await supabase.from("system_announcements").insert({
      title: announcementTitle,
      message: announcementMessage,
      user_id: currentUser?.id
    });

    setIsSending(false);

    if (error) {
      toast.error("Erro ao enviar aviso");
      console.error(error);
    } else {
      toast.success("Aviso enviado para todos os usuários!");
      setAnnouncementTitle("");
      setAnnouncementMessage("");
    }
  };

  const getStatusBadge = (status: string, expiresAt: string | null) => {
    const isExpired = expiresAt && new Date(expiresAt) < new Date();

    if (status === 'blocked') return <Badge className="bg-red-500 hover:bg-red-600 w-fit text-[10px] px-2 h-5">Bloqueado</Badge>;
    if (status === 'canceled') return <Badge className="bg-orange-500 hover:bg-orange-600 w-fit text-[10px] px-2 h-5">Cancelado</Badge>;
    if (isExpired) return <Badge className="bg-gray-500 hover:bg-gray-600 w-fit text-[10px] px-2 h-5">Vencido</Badge>;
    if (status === 'pending') return <Badge className="bg-yellow-500 hover:bg-yellow-600 w-fit text-[10px] px-2 h-5">Pendente</Badge>;
    if (status === 'active') return <Badge className="bg-green-500 hover:bg-green-600 w-fit text-[10px] px-2 h-5">Ativo</Badge>;
    if (status === 'trial') return <Badge className="bg-blue-500 hover:bg-blue-600 text-white w-fit text-[10px] px-2 h-5">Teste</Badge>;
    return <Badge variant="secondary" className="w-fit text-[10px] px-2 h-5">Desc.</Badge>;
  };

  const getLastAccessLabel = (dateString: string | null) => {
    if (!dateString) return "Nunca acessou";
    return formatDistanceToNow(new Date(dateString), { addSuffix: true, locale: ptBR });
  };

  const ManageActions = ({ user }: { user: UserProfile }) => (
    <div className="grid gap-2 pt-2">
      <Button
        className="w-full justify-start h-9 text-xs sm:text-sm"
        variant="outline"
        onClick={() => updateUserStatus(user.id, 'active', 30)}
      >
        <Calendar className="mr-2 h-3 w-3 sm:h-4 sm:w-4" /> Liberar 30 Dias
      </Button>
      <Button
        className="w-full justify-start h-9 text-xs sm:text-sm"
        variant="outline"
        onClick={() => updateUserStatus(user.id, 'active', 365)}
      >
        <Calendar className="mr-2 h-3 w-3 sm:h-4 sm:w-4" /> Liberar 1 Ano
      </Button>
      <Button
        className="w-full justify-start h-9 text-xs sm:text-sm"
        variant="outline"
        onClick={() => updateUserStatus(user.id, 'trial', 7)}
      >
        <Clock className="mr-2 h-3 w-3 sm:h-4 sm:w-4" /> Estender Teste
      </Button>
      <Button
        className="w-full justify-start h-9 text-xs sm:text-sm border-green-500 hover:bg-green-50 text-green-600 dark:hover:bg-green-900/20"
        variant="outline"
        onClick={() => updateUserStatus(user.id, 'active', 9999)}
      >
        <CheckCircle className="mr-2 h-3 w-3 sm:h-4 sm:w-4" /> Acesso Vitalício
      </Button>
      <Button
        className="w-full justify-start h-9 text-xs sm:text-sm text-destructive hover:bg-destructive/10"
        variant="outline"
        onClick={() => updateUserStatus(user.id, 'blocked', null)}
      >
        <Ban className="mr-2 h-3 w-3 sm:h-4 sm:w-4" /> Bloquear Acesso
      </Button>
      <Button
        className="w-full justify-start h-9 text-xs sm:text-sm text-destructive border-destructive/50 hover:bg-destructive/10 mt-2"
        variant="outline"
        onClick={() => {
          setIsDialogOpen(false);
          setUserToDelete(user);
        }}
      >
        <Trash2 className="mr-2 h-3 w-3 sm:h-4 sm:w-4" /> Excluir Usuário e Dados
      </Button>
    </div>
  );

  const PaginationControls = () => (
    <div className="flex items-center justify-end space-x-2 py-4">
      <div className="text-sm text-muted-foreground mr-4">
        Página {currentPage} de {totalPages || 1}
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
        disabled={currentPage === 1}
      >
        <ChevronLeft className="h-4 w-4" />
        Anterior
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
        disabled={currentPage === totalPages || totalPages === 0}
      >
        Próximo
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Shield className="h-6 w-6 sm:h-8 sm:w-8 text-primary flex-shrink-0" />
          <div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight">Painel Admin</h1>
            <p className="text-xs sm:text-sm text-muted-foreground">Área Restrita</p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="users" className="w-full">
        <TabsList className="w-full h-auto flex-col sm:flex-row sm:h-10 p-1 bg-muted/50">
          <TabsTrigger value="users" className="w-full sm:w-auto h-8 sm:h-auto">Usuários ({users.length})</TabsTrigger>
          <TabsTrigger value="announcements" className="w-full sm:w-auto h-8 sm:h-auto">Enviar Avisos</TabsTrigger>
          <TabsTrigger value="feedback" className="w-full sm:w-auto h-8 sm:h-auto">Cancelamentos ({feedbacks.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-primary" />
                Novos Usuários por Dia (Últimos 30 dias com atividade)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyNewUsers} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        borderColor: "hsl(var(--border))",
                        borderRadius: "0.5rem",
                      }}
                      labelStyle={{ color: "hsl(var(--foreground))" }}
                      formatter={(value: number) => [value, "Usuários"]}
                    />
                    <Bar dataKey="Novos Usuários" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
          <div className="flex flex-col sm:flex-row justify-between gap-4 items-center">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome ou email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <Button
                onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                variant="outline"
                size="sm"
                className="w-full sm:w-auto h-9"
              >
                <ArrowUpDown className="mr-2 h-4 w-4" />
                {sortOrder === 'desc' ? 'Recentes' : 'Antigos'}
              </Button>
              <Button
                onClick={() => setShowCleanDialog(true)}
                variant="destructive"
                size="sm"
                className="w-full sm:w-auto h-9"
              >
                <Trash2 className="mr-2 h-4 w-4" /> Limpar Inativos
              </Button>
              <Button onClick={loadData} variant="outline" size="sm" className="w-full sm:w-auto h-9">
                Atualizar Lista
              </Button>
            </div>
          </div>

          <div className="hidden md:block">
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome / Email</TableHead>
                        <TableHead>Criado em</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Último Acesso</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedUsers.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell>
                            <div className="font-medium">{user.full_name || "Sem nome"}</div>
                            <div className="text-xs text-muted-foreground">{user.email}</div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {format(parseISO(user.created_at), "dd/MM/yyyy", { locale: ptBR })}
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(user.subscription_status, user.access_expires_at)}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {getLastAccessLabel(user.last_sign_in_at)}
                          </TableCell>
                          <TableCell>
                            {user.access_expires_at
                              ? format(new Date(user.access_expires_at), "dd/MM/yyyy", { locale: ptBR })
                              : "-"}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenManage(user)}
                            >
                              Gerenciar
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="px-4 border-t">
                  <PaginationControls />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="md:hidden space-y-3">
            {paginatedUsers.map((user) => (
              <Card key={user.id} className="overflow-hidden">
                <CardContent className="p-3 sm:p-4">
                  <div className="flex justify-between items-start mb-3 gap-2">
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="font-semibold text-sm sm:text-base truncate">
                        {user.full_name || "Usuário sem nome"}
                      </div>
                      <div className="text-xs text-muted-foreground truncate" title={user.email}>
                        {user.email}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {getStatusBadge(user.subscription_status, user.access_expires_at)}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground mb-4 bg-muted/30 p-2 rounded">
                    <div>
                      <span className="block font-medium text-foreground">Último Acesso</span>
                      <span className="truncate block">{getLastAccessLabel(user.last_sign_in_at)}</span>
                    </div>
                    <div>
                      <span className="block font-medium text-foreground">Vencimento</span>
                      {user.access_expires_at
                        ? format(new Date(user.access_expires_at), "dd/MM/yy", { locale: ptBR })
                        : "-"}
                    </div>
                    <div>
                      <span className="block font-medium text-foreground">Criado em</span>
                      {format(parseISO(user.created_at), "dd/MM/yy", { locale: ptBR })}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full h-9"
                    onClick={() => handleOpenManage(user)}
                  >
                    <Shield className="h-3 w-3 mr-2" />
                    Gerenciar Acesso
                  </Button>
                </CardContent>
              </Card>
            ))}
            <PaginationControls />
          </div>
        </TabsContent>

        <TabsContent value="announcements" className="mt-4">
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="text-lg sm:text-xl">Enviar Novidades</CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                Envie um aviso para todos os usuários.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0">
              <form onSubmit={handleSendAnnouncement} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="title">Título do Aviso</Label>
                  <Input
                    id="title"
                    placeholder="Ex: Atualização do sistema"
                    value={announcementTitle}
                    onChange={(e) => setAnnouncementTitle(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="message">Mensagem Detalhada</Label>
                  <Textarea
                    id="message"
                    placeholder="Escreva a mensagem aqui..."
                    className="min-h-[120px]"
                    value={announcementMessage}
                    onChange={(e) => setAnnouncementMessage(e.target.value)}
                  />
                </div>

                <Button type="submit" disabled={isSending} className="w-full h-10">
                  {isSending ? "Enviando..." : (
                    <>
                      <Send className="mr-2 h-4 w-4" /> Enviar para Todos
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* --- ABA DE FEEDBACKS (Cancelamentos) --- */}
        <TabsContent value="feedback" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <div className="space-y-1">
                <CardTitle>Motivos de Cancelamento</CardTitle>
                <CardDescription>Gerencie os feedbacks recebidos.</CardDescription>
              </div>
            </CardHeader>

            <CardContent>
              {/* Barra de Ferramentas de Exclusão */}
              <div className="flex flex-col md:flex-row gap-4 mb-4 p-3 bg-muted/40 rounded-lg items-center justify-between">
                <div className="flex items-center gap-2 w-full md:w-auto">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={toggleSelectAllFeedbacks}
                    className="h-8 text-xs"
                  >
                    {selectedFeedbackIds.length === feedbacks.length && feedbacks.length > 0 ? (
                      <><XSquare className="h-4 w-4 mr-2" /> Desmarcar Todos</>
                    ) : (
                      <><CheckSquare className="h-4 w-4 mr-2" /> Marcar Todos</>
                    )}
                  </Button>

                  {selectedFeedbackIds.length > 0 && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={handleDeleteSelectedFeedbacks}
                      className="h-8 text-xs"
                    >
                      <Trash2 className="h-3 w-3 mr-2" />
                      Apagar Selecionados ({selectedFeedbackIds.length})
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto">
                  <span className="text-xs text-muted-foreground whitespace-nowrap">Apagar antigos:</span>
                  <Input
                    type="number"
                    className="h-8 w-16 text-xs"
                    value={deleteQuantity}
                    onChange={(e) => setDeleteQuantity(e.target.value)}
                    min="1"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDeleteOldestFeedbacks}
                    className="h-8 text-xs hover:bg-destructive/10 hover:text-destructive"
                  >
                    Apagar
                  </Button>
                </div>
              </div>

              {feedbacks.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground flex flex-col items-center">
                  <MessageSquareX className="h-10 w-10 mb-2 opacity-50" />
                  Nenhum feedback recebido ainda.
                </div>
              ) : (
                <div className="space-y-2">
                  {feedbacks.map((item) => (
                    <div
                      key={item.id}
                      className={`border rounded-lg p-3 transition-colors ${selectedFeedbackIds.includes(item.id) ? 'bg-primary/5 border-primary/30' : 'bg-card hover:bg-muted/10'}`}
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox
                          checked={selectedFeedbackIds.includes(item.id)}
                          onCheckedChange={() => toggleFeedbackSelection(item.id)}
                          className="mt-1"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-start mb-1">
                            <div>
                              <p className="font-semibold text-sm truncate">{item.profiles?.full_name || "Usuário"}</p>
                              <p className="text-[10px] text-muted-foreground truncate">{item.profiles?.email}</p>
                            </div>
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                              {format(new Date(item.created_at), "dd/MM/yy HH:mm")}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {item.reasons.map((reason, idx) => (
                              <Badge key={idx} variant="outline" className="bg-background text-[10px] h-5 px-1.5 font-normal">
                                {reason}
                              </Badge>
                            ))}
                          </div>

                          {item.comment && (
                            <div className="bg-muted/30 p-2 rounded border text-xs italic text-muted-foreground break-words">
                              "{item.comment}"
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="w-[95%] max-w-sm rounded-lg p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Gerenciar Acesso</DialogTitle>
            <DialogDescription className="text-xs break-all">
              {selectedUser?.email}
            </DialogDescription>
          </DialogHeader>
          {selectedUser && <ManageActions user={selectedUser} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={showCleanDialog} onOpenChange={setShowCleanDialog}>
        <AlertDialogContent className="w-[95%] max-w-lg rounded-lg p-4 sm:p-6">
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar Usuários Inativos?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              Isso excluirá todos os usuários sem acesso há mais de 3 meses.
              <br /><br />
              <strong>Ação irreversível. Todos os dados serão perdidos.</strong>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel className="w-full sm:w-auto mt-0">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCleanInactiveUsers}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 w-full sm:w-auto"
            >
              Confirmar Limpeza
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ConfirmationDialog
        isOpen={!!userToDelete}
        onOpenChange={(open) => !open && setUserToDelete(null)}
        title="Excluir Usuário Definitivamente?"
        description={
          <span>
            Tem certeza que deseja excluir o usuário <strong>{userToDelete?.email}</strong>?
            <br /><br />
            Isso removerá <strong>todos</strong> os dados (transações, orçamentos, configurações) permanentemente e liberará o e-mail para um novo cadastro.
            <br />
            Esta ação não pode ser desfeita.
          </span>
        }
        onConfirm={confirmDeleteUser}
        isConfirming={isDeletingUser}
        confirmText={isDeletingUser ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Excluindo...
          </>
        ) : "Sim, excluir tudo"}
        variant="destructive"
      />
    </div>
  );
}