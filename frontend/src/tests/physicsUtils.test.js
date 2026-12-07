import { describe, it, expect, vi } from 'vitest';
import {
  INITIAL_ROBOT_POSE,
  mapPwmToForce,
  motorsToForces,
  resetRobotBody,
} from '../utils/physicsUtils';

describe('physicsUtils: mapPwmToForce', () => {
  const MAX_FORCE = 0.005;

  it('should return 0 for undefined, null, or NaN inputs (Zero Trust)', () => {
    expect(mapPwmToForce(null)).toBe(0);
    expect(mapPwmToForce(undefined)).toBe(0);
    expect(mapPwmToForce('invalid')).toBe(0);
    expect(mapPwmToForce(NaN)).toBe(0);
  });

  it('should ignore values in deadzone (< 10 PWM)', () => {
    expect(mapPwmToForce(5)).toBe(0);
    expect(mapPwmToForce(9)).toBe(0);
  });

  it('should map valid PWM to correct force scalar', () => {
    expect(mapPwmToForce(255, MAX_FORCE)).toBe(MAX_FORCE);
    expect(mapPwmToForce(127.5, MAX_FORCE)).toBe(MAX_FORCE / 2);
  });

  it('should clamp extreme values to physical boundaries', () => {
    expect(mapPwmToForce(-550)).toBe(0);
    expect(mapPwmToForce(1000, MAX_FORCE)).toBe(MAX_FORCE);
  });
});

describe('physicsUtils: motorsToForces', () => {
  it('converte os dois motores e zera o que estiver ausente ou inválido', () => {
    expect(motorsToForces({ left: 255, right: 0 })).toEqual({ left: 0.005, right: 0 });
    expect(motorsToForces({ left: 180, right: 180 })).toEqual({ left: mapPwmToForce(180), right: mapPwmToForce(180) });
    expect(motorsToForces(undefined)).toEqual({ left: 0, right: 0 });
    expect(motorsToForces({ left: 'x', right: null })).toEqual({ left: 0, right: 0 });
  });
});

describe('physicsUtils: resetRobotBody', () => {
  it('reposiciona o robô na pose inicial e zera velocidades linear e angular', () => {
    const bodyApi = {
      setPosition: vi.fn(),
      setAngle: vi.fn(),
      setVelocity: vi.fn(),
      setAngularVelocity: vi.fn(),
    };
    const fakeRobot = { id: 'robot-1' };

    const ok = resetRobotBody(bodyApi, fakeRobot);
    expect(ok).toBe(true);
    expect(bodyApi.setPosition).toHaveBeenCalledWith(fakeRobot, {
      x: INITIAL_ROBOT_POSE.x,
      y: INITIAL_ROBOT_POSE.y,
    });
    expect(bodyApi.setAngle).toHaveBeenCalledWith(fakeRobot, INITIAL_ROBOT_POSE.angle);
    expect(bodyApi.setVelocity).toHaveBeenCalledWith(fakeRobot, { x: 0, y: 0 });
    expect(bodyApi.setAngularVelocity).toHaveBeenCalledWith(fakeRobot, 0);
  });

  it('retorna false com segurança se o corpo do robô ainda não foi montado', () => {
    expect(resetRobotBody(null, null)).toBe(false);
    expect(resetRobotBody({ setPosition: vi.fn() }, null)).toBe(false);
  });
});
