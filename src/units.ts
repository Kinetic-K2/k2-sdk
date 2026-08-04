import { K2ValidationError } from "./errors.js";

export const RAY = 10n ** 27n;
export const WAD = 10n ** 18n;
export const U128_MAX = (1n << 128n) - 1n;

export function rayToPercent(value: bigint): number {
  return Number(value) / Number(RAY) * 100;
}

export function wadToNumber(value: bigint): number {
  return Number(value) / Number(WAD);
}

export function toRawAmount(amount: string, decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new K2ValidationError("Token decimals must be an integer from 0 through 18.");
  }
  const match = amount.trim().match(/^(\d+)(?:\.(\d+))?$/);
  if (!match?.[1]) {
    throw new K2ValidationError(`Invalid decimal amount: ${amount}.`);
  }
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) {
    throw new K2ValidationError(`Amount ${amount} has more than ${decimals} fractional digits.`);
  }
  return BigInt(match[1]) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0") || "0");
}

export function fromRawAmount(raw: bigint, decimals: number): string {
  if (raw < 0n) {
    throw new K2ValidationError("Raw token amount must be non-negative.");
  }
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new K2ValidationError("Token decimals must be an integer from 0 through 18.");
  }
  if (decimals === 0) {
    return raw.toString();
  }
  const scale = 10n ** BigInt(decimals);
  const whole = raw / scale;
  const fraction = (raw % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction.length === 0 ? whole.toString() : `${whole}.${fraction}`;
}
