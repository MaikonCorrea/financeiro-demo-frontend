import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Wallet, Check, X, MailCheck } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { TermsDialog } from "@/components/TermsDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

export default function Auth() {
  const { signIn, signUp, resetPassword, resendEmail } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [signupData, setSignupData] = useState({
    email: "",
    password: "",
    fullName: "",
    confirmPassword: "",
  });
  const [resetEmail, setResetEmail] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [activeTab, setActiveTab] = useState("login");
  const [showConfirmEmailModal, setShowConfirmEmailModal] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(() => {
    // Inicializa o estado verificando se existe um cooldown ativo no localStorage
    const expiry = localStorage.getItem("resend-email-cooldown-expiry");
    if (expiry) {
      const remaining = Math.ceil((Number(expiry) - Date.now()) / 1000);
      return remaining > 0 ? remaining : 0;
    }
    return 0;
  });
  const [emailForResend, setEmailForResend] = useState("");
  const [passwordStrength, setPasswordStrength] = useState(0);

  // NOVO: Limpa todos os campos sempre que a página é acessada/montada
  useEffect(() => {
    setLoginData({ email: "", password: "" });
    setSignupData({
      email: "",
      password: "",
      fullName: "",
      confirmPassword: "",
    });
    setResetEmail("");
  }, []);

  // Efeito para gerenciar o contador de cooldown do reenvio de e-mail
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => {
        setResendCooldown((prev) => {
          const nextValue = prev - 1;
          if (nextValue <= 0) localStorage.removeItem("resend-email-cooldown-expiry");
          return nextValue;
        });
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  useEffect(() => {
    if (!signupData.password) {
      setPasswordStrength(0);
      return;
    }

    let strength = 0;
    const pwd = signupData.password;

    if (pwd.length >= 8) strength += 25;
    if (/\d/.test(pwd)) strength += 25;
    if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) strength += 25;
    if (/[!@#$%^&*(),.?":{}|<>]/.test(pwd)) strength += 25;

    setPasswordStrength(strength);
  }, [signupData.password]);

  const getPasswordStrengthLabel = () => {
    if (passwordStrength === 0) return "";
    if (passwordStrength <= 25) return "Fraca";
    if (passwordStrength <= 50) return "Média";
    if (passwordStrength <= 75) return "Boa";
    return "Forte";
  };

  const passwordRequirements = [
    { label: "Mínimo de 8 caracteres", test: signupData.password.length >= 8 },
    { label: "Contém números", test: /\d/.test(signupData.password) },
    {
      label: "Maiúsculas e minúsculas",
      test:
        /[a-z]/.test(signupData.password) && /[A-Z]/.test(signupData.password),
    },
    {
      label: "Caracteres especiais",
      test: /[!@#$%^&*(),.?":{}|<>]/.test(signupData.password),
    },
  ];

  // Função para formatar segundos em mm:ss
  const formatCooldown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const { error } = await signIn(loginData.email, loginData.password);

    if (error) {
      if (error.message === "Email not confirmed") {
        setEmailForResend(loginData.email);
        setShowConfirmEmailModal(true);
        setLoading(false);
        return;
      }
      toast.error("Erro ao fazer login", {
        description:
          error.message === "Invalid login credentials" ? "Email ou senha incorretos" : error.message,
      });
    } else {
      toast.success("Login realizado com sucesso!");
      // Redirecionamos para a home. A lógica de proteção de rotas
      // deve identificar se o usuário não tem plano e levá-lo para /plans
      // automaticamente, preservando o acesso de quem já é assinante.
      navigate("/");
    }

    setLoading(false);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    if (signupData.password !== signupData.confirmPassword) {
      toast.error("As senhas não coincidem");
      return;
    }

    if (passwordStrength < 75) {
      toast.error("Senha muito fraca", {
        description: "Por favor, fortaleça sua senha seguindo os requisitos.",
      });
      return;
    }

    if (!termsAccepted) {
      toast.error("Termos de Uso", {
        description: "Você precisa aceitar os termos para criar uma conta.",
      });
      return;
    }

    setLoading(true);

    const { error } = await signUp(
      signupData.email,
      signupData.password,
      signupData.fullName
    );

    if (error) {
      toast.error("Erro ao criar conta", {
        description:
          error.message === "User already registered"
            ? "Este email já está cadastrado"
            : error.message,
      });
    } else {
      setEmailForResend(signupData.email);
      setShowConfirmEmailModal(true);
    }

    setLoading(false);
  };

  const handleResendEmail = async () => {
    if (!emailForResend || resendCooldown > 0) return;
    setLoading(true);
    const { error } = await resendEmail(emailForResend);
    setLoading(false);

    if (error) {
      toast.error("Erro ao reenviar e-mail", {
        description: error.message,
      });
    } else {
      toast.success("E-mail de confirmação reenviado!", {
        description: "Verifique sua caixa de entrada novamente.",
      });
      const expiryTime = Date.now() + 60000;
      setResendCooldown(60);
      localStorage.setItem("resend-email-cooldown-expiry", expiryTime.toString());
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const { error } = await resetPassword(resetEmail);

    if (error) {
      toast.error("Erro ao enviar email", {
        description: error.message,
      });
    } else {
      toast.success("Email enviado!", {
        description: "Verifique sua caixa de entrada para redefinir sua senha",
      });
      setResetEmail("");
    }

    setLoading(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-success/5 p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <Wallet className="h-8 w-8 text-primary" />
          </div>
          <div>
            <CardTitle className="text-2xl">Mk System</CardTitle>
            <CardDescription>
              Gerencie suas finanças de forma simples e eficiente
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="login">Entrar</TabsTrigger>
              <TabsTrigger value="signup">Criar Conta</TabsTrigger>
              <TabsTrigger value="reset">Recuperar</TabsTrigger>
            </TabsList>

            {/* LOGIN */}
            <TabsContent value="login">
              <form
                onSubmit={handleLogin}
                className="space-y-4"
                autoComplete="off"
              >
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="seu@email.com"
                    value={loginData.email}
                    onChange={(e) =>
                      setLoginData({ ...loginData, email: e.target.value })
                    }
                    required
                    autoComplete="username"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Senha</Label>
                  <Input
                    id="login-password"
                    name="password"
                    type="password"
                    placeholder="••••••••"
                    value={loginData.password}
                    onChange={(e) =>
                      setLoginData({ ...loginData, password: e.target.value })
                    }
                    required
                    autoComplete="current-password" 
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Entrando..." : "Entrar"}
                </Button>
              </form>
            </TabsContent>

            {/* SIGNUP (CADASTRO) */}
            <TabsContent value="signup">
              <form
                onSubmit={handleSignup}
                className="space-y-4"
                autoComplete="off"
              >
                <div className="space-y-2">
                  <Label htmlFor="signup-name">Nome Completo</Label>
                  <Input
                    id="signup-name"
                    name="fullName"
                    type="text"
                    placeholder="Seu nome"
                    value={signupData.fullName}
                    onChange={(e) =>
                      setSignupData({ ...signupData, fullName: e.target.value })
                    }
                    required
                    autoComplete="name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    name="email"
                    type="email"
                    placeholder="seu@email.com"
                    value={signupData.email}
                    onChange={(e) =>
                      setSignupData({ ...signupData, email: e.target.value })
                    }
                    required
                    autoComplete="email"
                  />
                </div>

                {/* Campo de Senha com Validação Visual */}
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Senha</Label>
                  <Input
                    id="signup-password"
                    name="password"
                    type="password"
                    placeholder="••••••••"
                    value={signupData.password}
                    onChange={(e) =>
                      setSignupData({ ...signupData, password: e.target.value })
                    }
                    required
                    autoComplete="new-password" 
                  />

                  {signupData.password && (
                    <div className="space-y-2 animate-in fade-in slide-in-from-top-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          Força da senha:
                        </span>
                        <span
                          className={`font-medium ${
                            passwordStrength <= 25
                              ? "text-destructive"
                              : passwordStrength <= 50
                              ? "text-yellow-500"
                              : passwordStrength <= 75
                              ? "text-blue-500"
                              : "text-green-500"
                          }`}
                        >
                          {getPasswordStrengthLabel()}
                        </span>
                      </div>
                      <Progress
                        value={passwordStrength}
                        className="h-2 transition-all"
                      />

                      <div className="grid grid-cols-1 gap-1 rounded-lg border bg-muted/50 p-3">
                        <p className="text-xs font-medium text-muted-foreground mb-1">
                          Requisitos:
                        </p>
                        {passwordRequirements.map((req, index) => (
                          <div
                            key={index}
                            className="flex items-center gap-2 text-xs"
                          >
                            {req.test ? (
                              <Check className="h-3 w-3 text-green-500" />
                            ) : (
                              <X className="h-3 w-3 text-muted-foreground/50" />
                            )}
                            <span
                              className={
                                req.test
                                  ? "text-green-600 font-medium"
                                  : "text-muted-foreground"
                              }
                            >
                              {req.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-confirm">Confirmar Senha</Label>
                  <Input
                    id="signup-confirm"
                    name="confirmPassword"
                    type="password"
                    placeholder="••••••••"
                    value={signupData.confirmPassword}
                    onChange={(e) =>
                      setSignupData({
                        ...signupData,
                        confirmPassword: e.target.value,
                      })
                    }
                    required
                    autoComplete="new-password"
                  />
                </div>
                <div className="flex items-center space-x-2 py-2">
                  <Checkbox
                    id="terms"
                    checked={termsAccepted}
                    onCheckedChange={(checked) =>
                      setTermsAccepted(checked as boolean)
                    }
                  />
                  <label
                    htmlFor="terms"
                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                  >
                    Li e aceito os <TermsDialog />
                  </label>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={
                    loading || (signupData.password && passwordStrength < 75)
                  }
                >
                  {loading ? "Criando conta..." : "Criar Conta"}
                </Button>
              </form>
            </TabsContent>

            {/* RESET PASSWORD */}
            <TabsContent value="reset">
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="reset-email">Email</Label>
                  <Input
                    id="reset-email"
                    name="email"
                    type="email"
                    placeholder="seu@email.com"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                  <p className="text-xs text-muted-foreground">
                    Digite seu email para receber um link de recuperação de
                    senha
                  </p>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Enviando..." : "Enviar Email de Recuperação"}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Modal de Orientação para Confirmação de E-mail */}
      <Dialog open={showConfirmEmailModal} onOpenChange={setShowConfirmEmailModal}>
        <DialogContent className="w-[calc(100%-20px)] sm:max-w-md rounded-lg">
          <DialogHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 mb-4">
              <MailCheck className="h-6 w-6 text-primary" />
            </div>
            <DialogTitle className="text-center text-xl">Confirme seu E-mail</DialogTitle>
            <DialogDescription className="text-center text-base pt-2">
              Quase lá! Enviamos um link de confirmação para o seu e-mail{emailForResend ? <span> (<strong>{emailForResend}</strong>)</span> : ""}. 
              <br /><br />
              Por favor, verifique sua <strong>caixa de entrada</strong> e a pasta de <strong>spam</strong>. Você precisa clicar no link para ativar sua conta e acessar o sistema.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-col gap-2 mt-4">
            <Button 
              className="w-full font-bold"
              onClick={() => {
                setShowConfirmEmailModal(false);
                setActiveTab("login");
              }}
            >
              Entendi, ir para Login
            </Button>
            <Button 
              variant="outline"
              className="w-full"
              onClick={handleResendEmail}
              disabled={loading || resendCooldown > 0}
            >
              {loading 
                ? "Enviando..." 
                : resendCooldown > 0 
                  ? `Aguarde ${formatCooldown(resendCooldown)} para reenviar` 
                  : "Não recebi o e-mail, reenviar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}