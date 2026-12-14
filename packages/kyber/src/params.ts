/** ML-KEM constants and parameter sets (FIPS 203, section 8, Table 2). */
export const N = 256;
export const Q = 3329;
export const ZETA = 17;

export type ParamSet = {
  name: 'ML-KEM-512' | 'ML-KEM-768' | 'ML-KEM-1024';
  k: number;
  eta1: number;
  eta2: number;
  du: number;
  dv: number;
};

export const ML_KEM_512: ParamSet = { name: 'ML-KEM-512', k: 2, eta1: 3, eta2: 2, du: 10, dv: 4 };
export const ML_KEM_768: ParamSet = { name: 'ML-KEM-768', k: 3, eta1: 2, eta2: 2, du: 10, dv: 4 };
export const ML_KEM_1024: ParamSet = { name: 'ML-KEM-1024', k: 4, eta1: 2, eta2: 2, du: 11, dv: 5 };

export const PARAM_SETS = [ML_KEM_512, ML_KEM_768, ML_KEM_1024] as const;

/** Key, ciphertext and shared-secret sizes in bytes (FIPS 203, Table 3). */
export function sizes(p: ParamSet) {
  return {
    ek: 384 * p.k + 32,
    dk: 768 * p.k + 96,
    ct: 32 * (p.du * p.k + p.dv),
    ss: 32,
  };
}