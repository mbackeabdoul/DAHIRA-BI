import { useId, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface RegisterFormProps {
  disabled: boolean;
  submitting: boolean;
  onSubmit: (payload: {
    name: string;
    city: string;
    fullName: string;
    phone: string;
    password: string;
  }) => void;
}

export function RegisterForm({ disabled, submitting, onSubmit }: RegisterFormProps) {
  const baseId = useId();
  const nameId = `${baseId}-name`;
  const cityId = `${baseId}-city`;
  const fullNameId = `${baseId}-fullName`;
  const phoneId = `${baseId}-phone`;
  const passwordId = `${baseId}-password`;

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (disabled) return;
    onSubmit({ name, city, fullName, phone, password });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor={nameId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
          Nom de la dahira
        </label>
        <input
          id={nameId}
          type="text"
          required
          placeholder="Dahira Touba Darou Salam"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
        />
      </div>

      <div>
        <label htmlFor={cityId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
          Ville
        </label>
        <input
          id={cityId}
          type="text"
          required
          placeholder="Dakar"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
        />
      </div>

      <div>
        <label htmlFor={fullNameId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
          Nom complet du Dieuwrigne
        </label>
        <input
          id={fullNameId}
          type="text"
          required
          placeholder="Modou Diop"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
        />
      </div>

      <div>
        <label htmlFor={phoneId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
          Numéro de téléphone
        </label>
        <input
          id={phoneId}
          type="tel"
          required
          placeholder="77 000 00 00"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
        />
      </div>

      <div>
        <label htmlFor={passwordId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
          Mot de passe (8 caractères minimum)
        </label>
        <div className="relative">
          <input
            id={passwordId}
            type={showPassword ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-12 px-3.5 pr-11 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#707A6A] hover:text-[#181D16] cursor-pointer"
            aria-label="Afficher ou masquer le mot de passe"
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting || disabled}
        className="w-full py-3.5 rounded-xl bg-[#14532D] text-white font-semibold hover:bg-[#0F3E21] disabled:opacity-60 transition-colors cursor-pointer"
      >
        {submitting ? 'Création…' : 'Créer ma dahira'}
      </button>
    </form>
  );
}
