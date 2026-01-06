import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { NotificationSettings } from '@/integrations/supabase/types';

export function useNotificationSettings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('profiles')
        .select('notification_settings')
        .eq('id', user.id)
        .single();

      if (fetchError) throw fetchError;

      if (data?.notification_settings) {
        setSettings(data.notification_settings as NotificationSettings);
      }
    } catch (err: any) {
      setError(err.message);
      console.error("Error fetching notification settings:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSettings = async (newSettings: NotificationSettings): Promise<{ success: boolean; error?: any }> => {
    if (!user) {
      toast.error("Usuário não autenticado.");
      return { success: false };
    }

    setIsSaving(true);
    const oldSettings = settings;
    setSettings(newSettings); // Atualização otimista da UI

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ notification_settings: newSettings })
      .eq('id', user.id);

    setIsSaving(false);

    if (updateError) {
      toast.error("Erro ao salvar preferências de notificação.");
      setSettings(oldSettings); // Reverte em caso de erro
      return { success: false, error: updateError };
    }
    
    return { success: true };
  };

  return { settings, setSettings, loading, isSaving, error, updateSettings, refresh: fetchSettings };
}