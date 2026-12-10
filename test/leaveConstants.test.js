import { defaultStaffId, staffDetails } from '../src/constants/leave';

describe('defaultStaffId', () => {
  it('takes the first 5 digits of the user ID, skipping letters', () => {
    expect(defaultStaffId('6a1d7bba657be11734081ddd')).toBe('61765');
    expect(defaultStaffId('68306b205302544582c59f35')).toBe('68306');
    expect(defaultStaffId('64b0c0ffee00000000000007')).toBe('64000');
  });

  it('copes with a missing or short ID', () => {
    expect(defaultStaffId(undefined)).toBe('');
    expect(defaultStaffId('ab1c2')).toBe('12');
  });
});

describe('staffDetails', () => {
  it('prefers what HR entered', () => {
    expect(staffDetails({ _id: '6a1d7bba657be11734081ddd', employeeId: 'HAL-7' }).staffId).toBe('HAL-7');
  });

  it('falls back to the 5-digit ID, the role and the account date', () => {
    expect(
      staffDetails({ _id: '6a1d7bba657be11734081ddd', role: 'Waste Management Supervisor', createdAt: '2025-01-02' })
    ).toEqual({ staffId: '61765', position: 'Waste Management Supervisor', joiningDate: '2025-01-02' });
    expect(staffDetails({ role: 'PVT_manager' }).position).toBe('PVT manager');
  });
});
