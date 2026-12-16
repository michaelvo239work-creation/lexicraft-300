/** The built-in set of high-utility C1 analytical verbs, grouped by what they do in an argument. */
export interface CoreVerb {
  verb: string;
  group: string;
  meaning_vi: string;
  usage_tip_vi: string;
  /** verb + [object] */
  pattern: string;
  example: string;
  /** The verb as it appears in `example`; blanked out in the fill-in drill. */
  form: string;
  /** A wordy or passive version of `example`, for the type-to-fix drill. */
  draft: string;
}

const make = (group: string, rows: [string, string, string, string, string, string, string][]): CoreVerb[] =>
  rows.map(([verb, meaning_vi, usage_tip_vi, pattern, example, form, draft]) => ({ verb, group, meaning_vi, usage_tip_vi, pattern, example, form, draft }));

export const CORE_VERBS: CoreVerb[] = [
  ...make('Tạo ra & thúc đẩy', [
    ['generate', 'tạo ra', 'Dùng khi một nguồn tạo ra tiền, việc làm, dữ liệu.', 'generate + [revenue / jobs]', 'Tourism generates 12% of the city’s revenue.', 'generates', 'There is a generation of 12% of the city’s revenue by tourism.'],
    ['trigger', 'châm ngòi, gây ra ngay', 'Dùng cho một sự kiện làm việc khác xảy ra đột ngột. Không cần giới từ.', 'trigger + [a debate / layoffs]', 'The price hike triggered nationwide protests.', 'triggered', 'It was the price hike that was the cause of nationwide protests.'],
    ['fuel', 'tiếp sức, làm tăng thêm', 'Hay đi với thứ đang lớn dần: growth, inflation, anger.', 'fuel + [growth / inflation]', 'Cheap credit fueled the housing boom.', 'fueled', 'The housing boom was given fuel by cheap credit.'],
    ['spur', 'thúc đẩy', 'Chủ thể thường là chính sách hoặc áp lực. Mẫu: spur + ai + to V.', 'spur + [investment / firms to act]', 'Tax credits spurred investment in solar power.', 'spurred', 'The provision of tax credits led to an increase of investment in solar power.'],
    ['accelerate', 'đẩy nhanh', 'Dùng cho quá trình đã có sẵn, nay chạy nhanh hơn.', 'accelerate + [a shift / hiring]', 'The pandemic accelerated the shift to remote work.', 'accelerated', 'An acceleration of the shift to remote work was caused by the pandemic.'],
  ]),
  ...make('Thay đổi & phá vỡ', [
    ['alter', 'làm thay đổi', 'Trang trọng hơn change. Theo sau là tân ngữ trực tiếp.', 'alter + [priorities / rules]', 'Rising rents altered how young workers choose jobs.', 'altered', 'An alteration in how young workers choose jobs was made by rising rents.'],
    ['reshape', 'định hình lại', 'Dùng cho thay đổi lớn về cấu trúc: ngành, thị trường, thành phố.', 'reshape + [an industry / a city]', 'Online retail is reshaping city centers.', 'reshaping', 'There is a process of reshaping of city centers that online retail is doing.'],
    ['shift', 'chuyển dịch', 'Mẫu quen: shift + thứ gì + from A to B.', 'shift + [costs] + to + [group]', 'Insurers shifted more costs to patients.', 'shifted', 'More costs were made to be the responsibility of patients by insurers.'],
    ['disrupt', 'làm gián đoạn', 'Dùng khi hoạt động bình thường bị cắt ngang.', 'disrupt + [supply / classes]', 'Floods disrupted rice exports for two months.', 'disrupted', 'A disruption of rice exports for two months happened due to floods.'],
    ['undermine', 'làm suy yếu', 'Thường đi với thứ vô hình: trust, confidence, an argument.', 'undermine + [trust / a policy]', 'Repeated delays undermine public trust.', 'undermine', 'It is the case that repeated delays have an undermining effect on public trust.'],
  ]),
  ...make('Cho thấy & nhấn mạnh', [
    ['reveal', 'cho thấy, hé lộ', 'Chủ ngữ hay là data, a survey, a report. Mẫu: reveal that + mệnh đề.', 'reveal + [that + clause]', 'The survey reveals that half of all renters have no savings.', 'reveals', 'It is revealed in the survey that half of all renters have no savings.'],
    ['highlight', 'làm nổi bật', 'Dùng khi một bằng chứng làm người đọc chú ý tới vấn đề.', 'highlight + [a gap / a risk]', 'The outage highlighted the grid’s weak backup systems.', 'highlighted', 'A highlighting of the grid’s weak backup systems was provided by the outage.'],
    ['underscore', 'nhấn mạnh, củng cố', 'Gần nghĩa highlight nhưng mạnh hơn: bằng chứng xác nhận điều đã lo.', 'underscore + [the need for X]', 'The accident underscores the need for safer crossings.', 'underscores', 'The need for safer crossings is something that the accident underscores.'],
    ['reflect', 'phản ánh', 'Dùng khi con số là kết quả hoặc dấu vết của nguyên nhân sâu hơn.', 'reflect + [a trend / a choice]', 'Falling birth rates reflect the high cost of housing.', 'reflect', 'Falling birth rates are a reflection of the fact that housing has a high cost.'],
    ['signal', 'báo hiệu', 'Dùng cho dấu hiệu về điều sắp xảy ra hoặc ý định.', 'signal + [a slowdown / that + clause]', 'The hiring freeze signals a slower year ahead.', 'signals', 'There is a signal of a slower year ahead coming from the hiring freeze.'],
  ]),
  ...make('Giảm thiểu & xử lý', [
    ['curb', 'kìm hãm, hạn chế', 'Đi với thứ xấu đang tăng. Không cần giới từ.', 'curb + [inflation / traffic]', 'London curbed traffic with a congestion charge.', 'curbed', 'A congestion charge was used by London in order to achieve a curbing of traffic.'],
    ['offset', 'bù lại', 'Một lợi ích hoặc khoản thu cân lại một chi phí.', 'offset + [costs / losses]', 'Higher ticket sales offset the fuel bill.', 'offset', 'The fuel bill was subject to being offset by higher ticket sales.'],
    ['ease', 'làm dịu, giảm bớt', 'Đi với áp lực hoặc gánh nặng: pressure, shortages, fears.', 'ease + [pressure / shortages]', 'New nurses eased the pressure on emergency rooms.', 'eased', 'An easing of the pressure on emergency rooms was brought about by new nurses.'],
    ['absorb', 'hấp thụ, gánh', 'Dùng khi một bên tự chịu chi phí hoặc cú sốc.', 'absorb + [costs / a shock]', 'Small cafés absorbed the price increase for six months.', 'absorbed', 'For six months, the price increase was something small cafés did an absorption of.'],
    ['address', 'giải quyết', 'Theo sau là vấn đề. Không dùng “address to”.', 'address + [a problem / a gap]', 'The city must address its shortage of bus drivers.', 'address', 'It is necessary for the city to address to its shortage of bus drivers.'],
  ]),
  ...make('Tăng, giảm mức độ', [
    ['boost', 'đẩy lên', 'Dùng cho tác động tích cực lên một chỉ số.', 'boost + [output / turnout]', 'Free school meals boosted attendance by 8%.', 'boosted', 'There was a boost in attendance of 8% as a result of free school meals.'],
    ['expand', 'mở rộng', 'Dùng cho quy mô, phạm vi, dịch vụ.', 'expand + [access / capacity]', 'Vietnam expanded access to broadband in rural areas.', 'expanded', 'An expansion of access to broadband in rural areas was carried out by Vietnam.'],
    ['widen', 'nới rộng', 'Hay đi với gap, divide, deficit.', 'widen + [the gap / the deficit]', 'School closures widened the gap between rich and poor students.', 'widened', 'The gap between rich and poor students experienced a widening due to school closures.'],
    ['narrow', 'thu hẹp', 'Ngược với widen. Đi với gap, options, lead.', 'narrow + [the gap / options]', 'Online courses narrowed the skills gap.', 'narrowed', 'The skills gap was made narrower by the existence of online courses.'],
    ['erode', 'bào mòn', 'Giảm dần theo thời gian: savings, trust, margins.', 'erode + [savings / margins]', 'Inflation eroded household savings.', 'eroded', 'Household savings underwent an erosion because of inflation.'],
  ]),
  ...make('Cản trở & gây áp lực', [
    ['constrain', 'bó buộc', 'Một giới hạn khiến chủ thể không làm được nhiều hơn.', 'constrain + [growth / spending]', 'High debt constrains public spending.', 'constrains', 'Public spending is in a state of being constrained by high debt.'],
    ['hinder', 'cản trở', 'Mẫu quen: hinder + efforts to V.', 'hinder + [progress / efforts to V]', 'Poor roads hinder efforts to deliver vaccines.', 'hinder', 'Efforts to deliver vaccines face hindrance from the existence of poor roads.'],
    ['strain', 'gây căng', 'Đi với hệ thống hoặc nguồn lực có hạn.', 'strain + [budgets / services]', 'An aging population strains pension funds.', 'strains', 'Pension funds are put under strain by the fact that the population is aging.'],
    ['delay', 'trì hoãn', 'Sau delay dùng danh từ hoặc V-ing.', 'delay + [a decision / V-ing]', 'Many couples delay buying a home.', 'delay', 'A delay in the buying of a home is chosen by many couples.'],
    ['outweigh', 'lớn hơn, lấn át', 'So sánh hai phía: lợi ích và chi phí, rủi ro.', '[X] + outweigh + [Y]', 'For most patients, the benefits outweigh the risks.', 'outweigh', 'For most patients, it is the case that the risks are less than the benefits in weight.'],
  ]),
  ...make('Quyết định & lập luận', [
    ['argue', 'lập luận', 'Mẫu: argue that + mệnh đề. Chủ ngữ là người hoặc tổ chức.', 'argue + [that + clause]', 'Economists argue that rent caps reduce supply.', 'argue', 'It is argued by economists that rent caps lead to a reduction of supply.'],
    ['prioritize', 'ưu tiên', 'Mẫu: prioritize A over B.', 'prioritize + [A] + over + [B]', 'The council prioritized bike lanes over parking.', 'prioritized', 'Priority was given by the council to bike lanes instead of parking.'],
    ['allocate', 'phân bổ', 'Mẫu: allocate + tiền/thời gian + to/for.', 'allocate + [funds] + to + [use]', 'The ministry allocated $2 million to teacher training.', 'allocated', 'An allocation of $2 million to teacher training was made by the ministry.'],
    ['weigh', 'cân nhắc', 'Mẫu: weigh A against B.', 'weigh + [A] + against + [B]', 'Voters weigh lower taxes against weaker services.', 'weigh', 'A weighing up of lower taxes and weaker services is done by voters.'],
    ['enforce', 'thực thi', 'Đi với luật, quy định, thời hạn.', 'enforce + [a rule / a ban]', 'Police rarely enforce the helmet law.', 'enforce', 'Enforcement of the helmet law is a thing that police rarely do.'],
  ]),
];
