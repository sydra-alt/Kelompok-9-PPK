import {
  router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AuthBrandHeader } from '@/components/AuthBrandHeader';
import { AppIcon } from '@/components/AppIcon';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import {
  hasErrors,
  registerAssistant,
  registerStudent,
  validateRegister,
  type ValidationErrors,
} from '@/services/auth-service';
import { getErrorMessage } from '@/services/errors';

interface RegisterScreenProps {
  role?: 'praktikan' | 'asisten';
}

export default function RegisterScreen({ role = 'praktikan' }: RegisterScreenProps) {
  const { isOffline } = useNetworkStatus();
  const isAssistant = role === 'asisten';

  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
    setErrorBanner(null);
  };

  const handleRegister = async () => {
    const errors = validateRegister({ name, identifier, email, password, confirmPassword });
    setFieldErrors(errors);
    if (hasErrors(errors)) {
      setErrorBanner(Object.values(errors).find(Boolean) ?? 'Periksa kembali data pendaftaran.');
      return;
    }

    setSubmitting(true);
    setErrorBanner(null);
    try {
      if (isAssistant) {
        await registerAssistant({ name, identifier, email, password });
      } else {
        await registerStudent({ name, identifier, email, password });
      }
      // AuthContext routes the new account after its profile is created.
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
          ? err.code
          : '';
      if (code === 'auth/email-already-in-use') {
        setFieldErrors((previous) => ({ ...previous, email: 'Email ini sudah terdaftar.' }));
      }
      setErrorBanner(
        getErrorMessage(
          err,
          isAssistant
            ? 'Gagal mendaftarkan akun asisten.'
            : 'Gagal mendaftarkan akun praktikan.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AuthBrandHeader />
        <ConnectionBanner isOffline={isOffline} />

        {errorBanner ? (
          <FeedbackBanner
            testID="register-feedback"
            type="error"
            title="Registrasi gagal"
            message={errorBanner}
            onClose={() => setErrorBanner(null)}
          />
        ) : null}

        <View style={styles.card}>
          <View style={styles.rolePill}>
            <AppIcon name={isAssistant ? 'assistant' : 'person'} size={18} color={AppColors.primary} />
            <Text style={styles.rolePillText}>
              {isAssistant ? 'Role: Asisten' : 'Role: Praktikan'}
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Nama Lengkap</Text>
            <TextInput
              testID="register-name-input"
              value={name}
              editable={!submitting}
              onChangeText={(text) => {
                setName(text);
                clearFieldError('name');
              }}
              placeholder="Contoh: Ahmad Fauzan"
              placeholderTextColor={AppColors.textMuted}
              autoCapitalize="words"
              style={[styles.input, fieldErrors.name && styles.inputError]}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>NIM</Text>
            <TextInput
              testID="register-nim-input"
              value={identifier}
              editable={!submitting}
              onChangeText={(text) => {
                setIdentifier(text.replace(/\D/g, ''));
                clearFieldError('identifier');
              }}
              placeholder="Contoh: 2211102001"
              placeholderTextColor={AppColors.textMuted}
              keyboardType="number-pad"
              autoCapitalize="none"
              style={[styles.input, fieldErrors.identifier && styles.inputError]}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              testID="register-email-input"
              value={email}
              editable={!submitting}
              onChangeText={(text) => {
                setEmail(text);
                clearFieldError('email');
              }}
              placeholder="nama@mahasiswa.ac.id"
              placeholderTextColor={AppColors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, fieldErrors.email && styles.inputError]}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Kata Sandi</Text>
            <View style={[styles.passwordWrap, fieldErrors.password && styles.inputError]}>
              <TextInput
                testID="register-password-input"
                value={password}
                editable={!submitting}
                onChangeText={(text) => {
                  setPassword(text);
                  clearFieldError('password');
                }}
                placeholder="Minimal 6 karakter"
                placeholderTextColor={AppColors.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                style={styles.passwordInput}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                accessibilityState={{ selected: showPassword }}>
                <AppIcon name={showPassword ? 'eyeOff' : 'eye'} size={20} color={AppColors.primary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Konfirmasi Kata Sandi</Text>
            <View style={[styles.passwordWrap, fieldErrors.confirmPassword && styles.inputError]}>
              <TextInput
                testID="register-confirm-password-input"
                value={confirmPassword}
                editable={!submitting}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  clearFieldError('confirmPassword');
                }}
                placeholder="Ulangi kata sandi"
                placeholderTextColor={AppColors.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                style={styles.passwordInput}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                accessibilityState={{ selected: showPassword }}>
                <AppIcon name={showPassword ? 'eyeOff' : 'eye'} size={20} color={AppColors.primary} />
              </Pressable>
            </View>
          </View>

          <AppButton
            testID="register-submit-button"
            title={submitting ? 'Mendaftarkan...' : 'Daftar Sekarang'}
            icon={null}
            disabled={submitting}
            onPress={() => void handleRegister()}
          />

          <Pressable
            accessibilityRole="button"
            disabled={submitting}
            onPress={() => router.back()}
            style={({ pressed }) => [styles.loginLinkButton, pressed && styles.pressed]}>
            <Text style={styles.loginLinkText}>Sudah punya akun? Masuk</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  card: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    padding: Spacing.four,
    gap: Spacing.three,
    ...CardShadow,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primarySoft,
  },
  rolePillIcon: {
    fontSize: 13,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: AppColors.primaryDark,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: AppColors.text,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    fontSize: 14,
    color: AppColors.text,
    backgroundColor: AppColors.background,
  },
  passwordWrap: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    backgroundColor: AppColors.background,
  },
  passwordInput: {
    flex: 1,
    fontSize: 14,
    color: AppColors.text,
    paddingVertical: 10,
  },
  inputError: {
    borderColor: AppColors.danger,
    backgroundColor: AppColors.dangerSoft,
  },
  loginLinkButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.two,
  },
  loginLinkText: {
    color: AppColors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
});
