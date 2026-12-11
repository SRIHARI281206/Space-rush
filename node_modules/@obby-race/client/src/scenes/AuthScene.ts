import Phaser from 'phaser';
import { AuthManager } from '../services/AuthManager.ts';

interface AuthSceneData {
  mode?: 'login' | 'register';
}

/**
 * Responsive Login & Registration screen using a clean DOM overlay form
 * so desktop and mobile keyboards work reliably.
 */
export class AuthScene extends Phaser.Scene {
  private mode: 'login' | 'register' = 'login';
  private overlayEl: HTMLDivElement | null = null;
  private submitting = false;

  constructor() {
    super({ key: 'AuthScene' });
  }

  public init(data?: AuthSceneData): void {
    this.mode = data?.mode ?? 'login';
    this.submitting = false;
  }

  public create(): void {
    this.renderForm();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroyForm());
  }

  private renderForm(): void {
    this.destroyForm();

    const wrapper = document.createElement('div');
    wrapper.id = 'auth-overlay';
    Object.assign(wrapper.style, {
      position: 'fixed',
      inset: '0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      zIndex: '1000',
      background: 'rgba(4, 6, 16, 0.72)',
      userSelect: 'text',
      touchAction: 'auto',
    });

    const card = document.createElement('div');
    Object.assign(card.style, {
      width: '100%',
      maxWidth: '380px',
      background: '#0b132b',
      border: '2px solid #00e5ff',
      borderRadius: '10px',
      padding: '22px',
      color: '#ffffff',
      boxShadow: '0 0 28px rgba(0, 229, 255, 0.2)',
    });

    const title = document.createElement('h2');
    title.textContent =
      this.mode === 'login' ? 'PILOT LOGIN' : 'CREATE ACCOUNT';
    Object.assign(title.style, {
      margin: '0 0 14px 0',
      textAlign: 'center',
      fontSize: '20px',
      color: '#00e5ff',
      letterSpacing: '1px',
    });
    card.appendChild(title);

    const form = document.createElement('form');
    Object.assign(form.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
    });

    const makeInput = (
      type: string,
      placeholder: string,
      name: string,
      autocomplete: string
    ): HTMLInputElement => {
      const inp = document.createElement('input');
      inp.type = type;
      inp.name = name;
      inp.placeholder = placeholder;
      inp.setAttribute('autocomplete', autocomplete);
      inp.required = true;
      Object.assign(inp.style, {
        width: '100%',
        padding: '10px 12px',
        borderRadius: '6px',
        border: '1px solid #334155',
        background: '#050814',
        color: '#ffffff',
        fontSize: '14px',
        outline: 'none',
        userSelect: 'text',
        touchAction: 'auto',
      });
      return inp;
    };

    const emailOrIdInput = makeInput(
      this.mode === 'register' ? 'email' : 'text',
      this.mode === 'register' ? 'Email address' : 'Email or Username',
      'identifier',
      this.mode === 'register' ? 'email' : 'username'
    );
    form.appendChild(emailOrIdInput);

    let usernameInput: HTMLInputElement | null = null;
    if (this.mode === 'register') {
      usernameInput = makeInput(
        'text',
        'Username (3-20 chars)',
        'username',
        'username'
      );
      form.appendChild(usernameInput);
    }

    const passwordInput = makeInput(
      'password',
      'Password (min 6 chars)',
      'password',
      this.mode === 'register' ? 'new-password' : 'current-password'
    );
    form.appendChild(passwordInput);

    let confirmInput: HTMLInputElement | null = null;
    if (this.mode === 'register') {
      confirmInput = makeInput(
        'password',
        'Confirm password',
        'confirmPassword',
        'new-password'
      );
      form.appendChild(confirmInput);
    }

    const feedback = document.createElement('div');
    Object.assign(feedback.style, {
      minHeight: '18px',
      fontSize: '12px',
      color: '#ff3d8b',
      textAlign: 'center',
    });
    form.appendChild(feedback);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.textContent =
      this.mode === 'login' ? 'LOGIN' : 'REGISTER ACCOUNT';
    Object.assign(submitBtn.style, {
      padding: '11px',
      borderRadius: '6px',
      border: 'none',
      background: '#00e5ff',
      color: '#040610',
      fontWeight: '700',
      fontSize: '14px',
      cursor: 'pointer',
    });
    form.appendChild(submitBtn);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent =
      this.mode === 'login'
        ? 'Need an account? Register'
        : 'Already have an account? Login';
    Object.assign(toggleBtn.style, {
      padding: '8px',
      borderRadius: '6px',
      border: '1px solid #334155',
      background: 'transparent',
      color: '#8be9fd',
      fontSize: '13px',
      cursor: 'pointer',
    });
    toggleBtn.addEventListener('click', () => {
      this.mode = this.mode === 'login' ? 'register' : 'login';
      this.renderForm();
    });
    form.appendChild(toggleBtn);

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.textContent = '← BACK TO MENU';
    Object.assign(backBtn.style, {
      padding: '8px',
      borderRadius: '6px',
      border: 'none',
      background: '#1e293b',
      color: '#cbd5e1',
      fontSize: '13px',
      fontWeight: '600',
      cursor: 'pointer',
    });
    backBtn.addEventListener('click', () => {
      this.destroyForm();
      this.scene.start('MenuScene');
    });
    form.appendChild(backBtn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.submitting) return;

      const idVal = emailOrIdInput.value.trim();
      const pwVal = passwordInput.value;

      if (this.mode === 'register') {
        const userVal = usernameInput?.value.trim() ?? '';
        const confirmVal = confirmInput?.value ?? '';
        if (pwVal !== confirmVal) {
          feedback.textContent = 'Passwords do not match.';
          return;
        }
        this.submitting = true;
        submitBtn.disabled = true;
        feedback.style.color = '#8be9fd';
        feedback.textContent = 'Creating account...';
        const res = await AuthManager.getInstance().register(idVal, userVal, pwVal);
        this.submitting = false;
        submitBtn.disabled = false;
        if (!res.ok) {
          feedback.style.color = '#ff3d8b';
          feedback.textContent = res.error ?? 'Registration failed.';
          return;
        }
      } else {
        this.submitting = true;
        submitBtn.disabled = true;
        feedback.style.color = '#8be9fd';
        feedback.textContent = 'Logging in...';
        const res = await AuthManager.getInstance().login(idVal, pwVal);
        this.submitting = false;
        submitBtn.disabled = false;
        if (!res.ok) {
          feedback.style.color = '#ff3d8b';
          feedback.textContent = res.error ?? 'Invalid credentials.';
          return;
        }
      }

      this.destroyForm();
      this.scene.start('MenuScene');
    });

    card.appendChild(form);
    wrapper.appendChild(card);
    document.body.appendChild(wrapper);
    this.overlayEl = wrapper;
  }

  private destroyForm(): void {
    if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }
  }
}
