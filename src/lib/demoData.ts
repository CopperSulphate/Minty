/**
 * Realistic Indian personal finance sample dataset for "Explore Demo Mode".
 * Strictly fictional values — lets new users experience every chart, donut,
 * waterfall, SIP curve, EMI amortization, goal, and insurance card instantly.
 */
export function buildDemoState(currentYYYYMM: string) {
  const shift = (ym: string, delta: number) => {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const m0 = currentYYYYMM;
  const m1 = shift(currentYYYYMM, -1);
  const m2 = shift(currentYYYYMM, -2);
  const m3 = shift(currentYYYYMM, -3);
  const m4 = shift(currentYYYYMM, -4);
  const m5 = shift(currentYYYYMM, -5);

  const tx = (
    id: string,
    date: string,
    type: 'income' | 'expense' | 'investment',
    category: string,
    amount: number,
    paymentMethod: string,
    note: string,
    isEssential = false
  ) => ({ id, date, type, category, amount, paymentMethod, note, isEssential });

  const transactions = [
    // Current month
    tx('d_tx_1', `${m0}-01`, 'income', 'Income', 85000, 'Net Banking', 'Monthly Salary'),
    tx('d_tx_2', `${m0}-02`, 'expense', 'Rent', 18000, 'Auto-Debit', '2BHK Flat Rent', true),
    tx('d_tx_3', `${m0}-05`, 'expense', 'EMIs', 9200, 'Auto-Debit', 'Bike Loan EMI', true),
    tx('d_tx_4', `${m0}-06`, 'investment', 'Investments', 15000, 'Auto-Debit', 'Nifty 50 Index SIP'),
    tx('d_tx_5', `${m0}-07`, 'investment', 'Investments', 5000, 'Auto-Debit', 'PPF Monthly Deposit'),
    tx('d_tx_6', `${m0}-08`, 'expense', 'Groceries', 6200, 'UPI', 'Supermarket & Veggies', true),
    tx('d_tx_7', `${m0}-10`, 'expense', 'Utilities', 2800, 'UPI', 'Electricity, Wi-Fi & Mobile', true),
    tx('d_tx_8', `${m0}-12`, 'expense', 'Transport', 2400, 'UPI', 'Fuel & Metro', true),
    tx('d_tx_9', `${m0}-14`, 'expense', 'Dining', 3400, 'Credit Card', 'Weekend Dinner & Coffee', false),
    tx('d_tx_10', `${m0}-16`, 'expense', 'Subscriptions', 1100, 'Auto-Debit', 'Streaming & Cloud', false),
    tx('d_tx_11', `${m0}-18`, 'expense', 'Shopping', 4500, 'Credit Card', 'Running Shoes', false),
    // Previous months (for real 6-month trend bars & rolling EF)
    tx('d_tx_12', `${m1}-01`, 'income', 'Income', 85000, 'Net Banking', 'Monthly Salary'),
    tx('d_tx_13', `${m1}-02`, 'expense', 'Rent', 18000, 'Auto-Debit', 'Flat Rent', true),
    tx('d_tx_14', `${m1}-05`, 'expense', 'EMIs', 9200, 'Auto-Debit', 'Bike Loan EMI', true),
    tx('d_tx_15', `${m1}-06`, 'investment', 'Investments', 20000, 'Auto-Debit', 'SIP + PPF'),
    tx('d_tx_16', `${m1}-10`, 'expense', 'Groceries', 6800, 'UPI', 'Monthly Groceries', true),
    tx('d_tx_17', `${m1}-14`, 'expense', 'Utilities', 2600, 'UPI', 'Bills', true),
    tx('d_tx_18', `${m1}-20`, 'expense', 'Dining', 4200, 'Credit Card', 'Friends Outing', false),
    tx('d_tx_19', `${m2}-01`, 'income', 'Income', 82000, 'Net Banking', 'Monthly Salary'),
    tx('d_tx_20', `${m2}-02`, 'expense', 'Rent', 18000, 'Auto-Debit', 'Flat Rent', true),
    tx('d_tx_21', `${m2}-05`, 'expense', 'EMIs', 9200, 'Auto-Debit', 'Bike Loan EMI', true),
    tx('d_tx_22', `${m2}-06`, 'investment', 'Investments', 18000, 'Auto-Debit', 'SIPs'),
    tx('d_tx_23', `${m2}-11`, 'expense', 'Groceries', 5900, 'UPI', 'Groceries', true),
    tx('d_tx_24', `${m2}-18`, 'expense', 'Travel', 5500, 'Credit Card', 'Weekend Trip', false),
    tx('d_tx_25', `${m3}-01`, 'income', 'Income', 82000, 'Net Banking', 'Monthly Salary'),
    tx('d_tx_26', `${m3}-02`, 'expense', 'Rent', 18000, 'Auto-Debit', 'Flat Rent', true),
    tx('d_tx_27', `${m3}-05`, 'expense', 'EMIs', 9200, 'Auto-Debit', 'Bike Loan EMI', true),
    tx('d_tx_28', `${m3}-06`, 'investment', 'Investments', 15000, 'Auto-Debit', 'SIPs'),
    tx('d_tx_29', `${m3}-12`, 'expense', 'Groceries', 6400, 'UPI', 'Groceries', true),
    tx('d_tx_30', `${m3}-15`, 'expense', 'Health', 1800, 'UPI', 'Dental Checkup', true),
    tx('d_tx_31', `${m4}-01`, 'income', 'Income', 80000, 'Net Banking', 'Monthly Salary'),
    tx('d_tx_32', `${m4}-03`, 'expense', 'Rent', 18000, 'Auto-Debit', 'Flat Rent', true),
    tx('d_tx_33', `${m4}-06`, 'expense', 'EMIs', 9200, 'Auto-Debit', 'Bike Loan EMI', true),
    tx('d_tx_34', `${m4}-07`, 'investment', 'Investments', 15000, 'Auto-Debit', 'SIPs'),
    tx('d_tx_35', `${m4}-14`, 'expense', 'Groceries', 6100, 'UPI', 'Groceries', true),
    tx('d_tx_35b', `${m4}-18`, 'expense', 'Utilities', 2500, 'UPI', 'Bills & Wi-Fi', true),
    tx('d_tx_35c', `${m4}-22`, 'expense', 'Dining', 3100, 'Credit Card', 'Weekend Dining', false),
    tx('d_tx_36', `${m5}-01`, 'income', 'Income', 80000, 'Net Banking', 'Monthly Salary'),
    tx('d_tx_37', `${m5}-02`, 'expense', 'Rent', 18000, 'Auto-Debit', 'Flat Rent', true),
    tx('d_tx_38', `${m5}-05`, 'expense', 'EMIs', 9200, 'Auto-Debit', 'Bike Loan EMI', true),
    tx('d_tx_39', `${m5}-07`, 'investment', 'Investments', 12000, 'Auto-Debit', 'SIPs'),
    tx('d_tx_40', `${m5}-11`, 'expense', 'Groceries', 5700, 'UPI', 'Groceries', true),
    tx('d_tx_40b', `${m5}-15`, 'expense', 'Utilities', 2400, 'UPI', 'Bills & Wi-Fi', true),
    tx('d_tx_40c', `${m5}-21`, 'expense', 'Transport', 2100, 'UPI', 'Fuel & Metro', true)
  ];

  const investments = [
    { id: 'd_inv_1', name: 'Nifty 50 Index Fund', type: 'Mutual Funds', investedAmount: 240000, currentValue: 298000, isPledged: false },
    { id: 'd_inv_2', name: 'Parag Parikh Flexi Cap', type: 'Mutual Funds', investedAmount: 150000, currentValue: 184000, isPledged: false },
    { id: 'd_inv_3', name: 'Bluechip Equity Basket', type: 'Stocks', investedAmount: 95000, currentValue: 112500, isPledged: false },
    { id: 'd_inv_4', name: 'PPF Account', type: 'PPF', investedAmount: 165000, currentValue: 192000, isPledged: false },
    { id: 'd_inv_5', name: 'Sovereign Gold Bond', type: 'Gold', investedAmount: 60000, currentValue: 78500, isPledged: false },
    { id: 'd_inv_6', name: 'Bank FD (Collateral)', type: 'FD', investedAmount: 100000, currentValue: 107000, isPledged: true }
  ];

  const emis = [
    {
      id: 'd_emi_1',
      name: 'Bike Loan',
      monthlyEmi: 9200,
      startDate: shift(currentYYYYMM, -10),
      tenureMonths: 36,
      completedMonths: 10,
      dueDay: 5,
      principal: 215000,
      annualRate: 9.8
    }
  ];

  const goals = [
    { id: 'd_goal_1', name: 'Japan Trip', targetAmount: 250000, savedAmount: 115000, targetDate: `${Number(m0.slice(0, 4)) + 2}-04-01`, priority: 'Medium' },
    { id: 'd_goal_2', name: 'Home Down Payment', targetAmount: 1500000, savedAmount: 420000, targetDate: `${Number(m0.slice(0, 4)) + 5}-12-01`, priority: 'High' }
  ];

  const insurance = [
    { id: 'd_ins_1', type: 'Personal Health', insurer: 'Family Floater Health', coverage: 1000000, premium: 16500, renewalDate: `${Number(m0.slice(0, 4)) + 1}-03-15`, notes: 'No room-rent cap · Covers spouse & parents' },
    { id: 'd_ins_2', type: 'Term Life', insurer: 'Term Life Shield', coverage: 10000000, premium: 11200, renewalDate: `${Number(m0.slice(0, 4)) + 1}-08-01`, notes: 'Pure term cover till age 60' }
  ];

  const recurring = [
    { id: 'd_rec_1', title: 'Monthly Salary', type: 'income', category: 'Income', amount: 85000, day: 1, paymentMethod: 'Net Banking', lastPostedMonth: m0 },
    { id: 'd_rec_2', title: 'Flat Rent', type: 'expense', category: 'Rent', amount: 18000, day: 2, paymentMethod: 'Auto-Debit', lastPostedMonth: m0 },
    { id: 'd_rec_3', title: 'Nifty 50 Index SIP', type: 'investment', category: 'Investments', amount: 15000, day: 6, paymentMethod: 'Auto-Debit', lastPostedMonth: m0 },
    { id: 'd_rec_4', title: 'Bike Loan EMI', type: 'expense', category: 'EMIs', amount: 9200, day: 5, paymentMethod: 'Auto-Debit', lastPostedMonth: m0 },
    { id: 'd_rec_5', title: 'Streaming & Cloud', type: 'expense', category: 'Subscriptions', amount: 1100, day: 16, paymentMethod: 'Auto-Debit', lastPostedMonth: m0 }
  ];

  const budgets = {
    Rent: 18000,
    Groceries: 8000,
    Utilities: 3500,
    Transport: 3500,
    Dining: 4500,
    Shopping: 5000,
    Subscriptions: 1500
  };

  return {
    version: 3,
    isDemo: true,
    profile: {
      onboarded: true,
      name: 'Explorer',
      monthlyIncome: 85000,
      salaryDay: 1,
      bankBalance: 148000,
      monthlyBuffer: 25000,
      essentialBaselineFallback: 35000,
      emergencyLookback: 6,
      emergencyTargetMonths: 6,
      hideBalances: false,
      theme: 'light',
      includeBankInEmergency: true,
      autoUpdateBankBalance: true,
      appLockEnabled: false,
      pinHash: ''
    },
    transactions,
    investments,
    emis,
    goals,
    insurance,
    recurring,
    budgets
  };
}
