import { defaultStaffId, staffDetails, stageLabel, approverNames, stageWithNames, withStartDate } from '../src/constants/leave';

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

describe('approver names on steps', () => {
  const approvers = {
    SUPERVISOR: ['Bayo Sup'],
    HOD: ['Jane Head'],
    MD: [],
    HR: ['Ada HR', 'Bola HR', 'Chi HR', 'Dayo HR'],
  };
  const pending = (stage) => ({ status: 'Pending', stage, approvers });

  it('puts the head of department next to the step it is waiting for', () => {
    expect(stageLabel(pending('HOD'))).toBe('Head of Department (Jane Head)');
  });

  it('shortens long lists and says when nobody holds the step', () => {
    expect(stageLabel(pending('HR'))).toBe('Human Resources (Ada HR, Bola HR +2 more)');
    expect(stageLabel(pending('MD'))).toBe('Managing Director (not set)');
    expect(stageLabel(pending(null))).toBe('Human Resources (Ada HR, Bola HR +2 more)');
  });

  it('falls back to the plain label when the server sent no names', () => {
    expect(stageLabel({ status: 'Pending', stage: 'HOD' })).toBe('Head of Department');
    expect(approverNames({ status: 'Pending' }, 'HOD')).toBe('');
    expect(stageWithNames({}, 'MD')).toBe('Managing Director');
  });

  it('is null for requests that are not pending', () => {
    expect(stageLabel({ status: 'Approved', stage: null, approvers: null })).toBeNull();
  });
});

describe('withStartDate', () => {
  test('the end date follows a later start date', () => {
    expect(withStartDate({ startDate: '2027-01-04', endDate: '2027-01-04' }, '2027-02-01'))
      .toEqual({ startDate: '2027-02-01', endDate: '2027-02-01' });
  });

  test('an end date now before the start moves up to it', () => {
    expect(withStartDate({ startDate: '2027-01-04', endDate: '2027-01-08' }, '2027-01-20').endDate).toBe('2027-01-20');
  });

  test('an end date already chosen after the new start is kept', () => {
    expect(withStartDate({ startDate: '2027-01-04', endDate: '2027-01-15' }, '2027-01-06').endDate).toBe('2027-01-15');
  });

  test('an empty end date takes the start date', () => {
    expect(withStartDate({ startDate: '', endDate: '' }, '2027-03-01').endDate).toBe('2027-03-01');
  });
});
