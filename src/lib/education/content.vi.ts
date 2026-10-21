/**
 * Track D in Vietnamese (curriculum spec v1 §10: Vietnamese first for the
 * D track, audio-primary). Keyed by module code so it survives id changes;
 * the generator attaches each entry to the lesson and assessment items of
 * that module and fails if the shapes drift apart.
 *
 * Status: translation_status machine, native_review_required, and
 * legal_review_required (every D lesson cites a Revenue Share clause; the
 * English agreement governs). translated_from_version 1.
 * Thresholds are policy tokens, exactly as in the English source.
 */

export interface ViModule {
  lessonTitle: string;
  bodyMd: string;
  /** Item prompts and options in the same order as the English assessment. */
  items: Array<{ prompt: string; options: string[] }>;
}

export const VI_TRACK_D: Record<string, ViModule> = {
  D1: {
    lessonTitle: 'Tiền giá sàn và phần chia doanh thu là hai khoản riêng',
    bodyMd: `
Bạn được trả hai lần. Khoản giá sàn — {{policy.floorPerLb}} đô la một pao — đến khi lô cà phê của bạn được xác minh lúc nhận hàng. Phần chia doanh thu đến sau, khi lô được bán. Khoản này không thay thế khoản kia, và việc khoản thứ hai chậm không bao giờ huỷ khoản thứ nhất.

Nếu có ai — người thu gom, đại lý, bất kỳ ai — nói rằng tiền giá sàn phụ thuộc vào lần bán cuối cùng, điều đó là sai. Giá sàn là của bạn ngay khi lô được xác minh.
    `,
    items: [
      { prompt: 'Khi nào bạn nhận tiền giá sàn?', options: ['Khi lô được bán cho nhà rang', 'Khi lô được xác minh lúc nhận hàng', 'Sau 12 tháng', 'Khi người thu gom quyết định'] },
      { prompt: 'Phần chia doanh thu…', options: ['Thay thế tiền giá sàn', 'Được trả thêm ngoài tiền giá sàn khi lô được bán', 'Chỉ dành cho người thu gom', 'Là tuỳ chọn'] },
    ],
  },
  D2: {
    lessonTitle: 'Giải thích từng dòng trên biên nhận',
    bodyMd: `
Biên nhận của bạn ghi mọi con số dùng để trả tiền cho bạn: khối lượng tịnh, điểm cup, bậc, giá sàn, giá bán cuối cùng, từng khoản khấu trừ được liệt kê riêng, tỷ lệ phần chia của bạn, và số tiền cuối cùng. Không có gì bị giấu trong một con số tổng.

Bài này đi qua biên nhận gần nhất của bạn, từng dòng một. Học xong, bạn có thể tự kiểm tra phép tính của chúng tôi — đó chính là mục đích của biên nhận.
    `,
    items: [
      { prompt: 'Điều nào sau đây được ghi thành dòng riêng trên biên nhận?', options: ['Chỉ số tiền cuối cùng', 'Khối lượng tịnh, điểm cup, bậc, các khoản khấu trừ, tỷ lệ chia và số tiền — từng mục riêng', 'Chỉ điểm cup', 'Chỉ khối lượng'] },
      { prompt: 'Biên nhận tồn tại để…', options: ['Bạn có thể tự kiểm tra phép tính của công ty', 'Cơ quan thuế hài lòng', 'Người thu gom có thể thu phí', 'Ngân hàng yêu cầu'] },
    ],
  },
  D3: {
    lessonTitle: 'Mười thuộc tính, ba bát, và vì sao một chữ số thập phân quan trọng',
    bodyMd: `
Người thử nếm được đào tạo chấm cà phê của bạn theo mười thuộc tính — hương khô, hương vị, hậu vị, độ chua, thể chất, độ cân bằng, độ ngọt, độ đồng đều, độ sạch, và đánh giá tổng thể. Ba bát được nếm và lấy điểm trung bình. Kết quả là một con số có một chữ số thập phân.

Chữ số thập phân đó là tiền. Một lô đạt {{policy.shareTier1Min}}.0 điểm được chia {{policy.shareTier1Pct}} %; cùng lô đó thấp hơn một phần mười điểm chỉ được chia {{policy.shareTier2Pct}} %. Bậc khác nhau trả phần chia khác nhau, vì vậy điểm không bao giờ được làm tròn lên hay xuống.
    `,
    items: [
      { prompt: 'Có bao nhiêu bát được nếm để cho một điểm?', options: ['Một', 'Hai', 'Ba, lấy trung bình', 'Mười'] },
      { prompt: 'Vì sao một phần mười điểm có thể thay đổi số tiền bạn nhận?', options: ['Nghe hay hơn', 'Ở ranh giới bậc, nó đưa lô sang bậc có tỷ lệ chia khác', 'Nó không bao giờ thay đổi gì', 'Quy định xuất khẩu'] },
    ],
  },
  D4: {
    lessonTitle: 'Từ khoảng điểm đến tỷ lệ chia, kèm phép tính mẫu',
    bodyMd: `
Năm bậc nối điểm cup với tỷ lệ chia doanh thu. Điểm càng cao, phần chia càng lớn: từ {{policy.shareTier1Min}} điểm trở lên được {{policy.shareTier1Pct}} %; từ {{policy.shareTier2Min}} điểm được {{policy.shareTier2Pct}} %; từ {{policy.shareTier3Min}} điểm được {{policy.shareTier3Pct}} %; từ {{policy.shareTier4Min}} điểm được {{policy.shareTier4Pct}} %; thấp hơn thì không có phần chia.

Ranh giới là chính xác: cùng một lô ngay dưới {{policy.shareTier2Min}} điểm và đúng {{policy.shareTier2Min}} điểm nhận số tiền khác nhau ({{policy.shareTier3Pct}} % so với {{policy.shareTier2Pct}} %). Bậc của bạn được in trên biên nhận. Nếu điểm và bậc trên biên nhận không khớp với bảng, hãy hỏi — biên nhận có để làm việc đó.
    `,
    items: [
      { prompt: 'Một lô đạt {{policy.shareTier2Min}} điểm được chia theo…', options: ['Tỷ lệ thấp hơn so với cùng lô ngay dưới mức đó', 'Tỷ lệ cao hơn so với cùng lô ngay dưới mức đó', 'Tỷ lệ bằng với lô ngay dưới mức đó', 'Không có phần chia'] },
      { prompt: 'Bậc của bạn được ghi ở đâu?', options: ['Chỉ ở kho', 'Trên Biên nhận Giá Thật của bạn', 'Được giữ bí mật', 'Chỉ trong hợp đồng xuất khẩu'] },
    ],
  },
  D5: {
    lessonTitle: 'Dải độ ẩm mục tiêu và cái giá của phơi quá khô hay chưa đủ khô',
    bodyMd: `
Độ ẩm được đo khi nhận hàng, so với dải mục tiêu trong hợp đồng: {{policy.moistureMinPct}}–{{policy.moistureMaxPct}} %. Cà phê chưa đủ khô dễ bị mốc và bị từ chối; cà phê phơi quá khô mất khối lượng mà bạn được trả tiền và có thể giảm chất lượng cup. Cả hai hướng đều làm bạn mất tiền.

Phơi đến đúng dải, không thấp hơn. Số đo lúc nhận hàng được cho bạn xem và in trên biên nhận — bạn có thể tự kiểm tra.
    `,
    items: [
      { prompt: 'Phơi quá khô, thấp hơn dải mục tiêu, làm bạn thiệt vì…', options: ['Không thiệt gì', 'Bạn mất khối lượng được trả tiền và có thể giảm chất lượng cup', 'Cà phê ngon hơn', 'Giao hàng nhanh hơn'] },
      { prompt: 'Số đo độ ẩm được ghi ở đâu?', options: ['Không ở đâu cả', 'Trên biên nhận của bạn, đo lúc nhận hàng', 'Chỉ trong sổ của người thu gom', 'Chỉ khi có tranh chấp'] },
    ],
  },
  D6: {
    lessonTitle: 'Sai lệch được khai báo không bị phạt; giấu đi là một ngoại lệ',
    bodyMd: `
Nếu có điều gì khác đi trong quá trình chế biến — phơi bị chậm, gặp mưa, thay đổi cách lên men — hãy báo cho chúng tôi. Sai lệch được khai báo sẽ được ghi lại và không bị phạt. Sai lệch không khai báo mà bị phát hiện sau đó được xử lý như một ngoại lệ nghiêm trọng.

Sự khác biệt này đáng giá bằng tiền và thường bị hiểu sai. Trung thực lúc giao hàng được bảo vệ; im lặng bị phát hiện sau thì không.
    `,
    items: [
      { prompt: 'Lô của bạn bị phơi chậm trong lúc chế biến. Bạn nên…', options: ['Giấu đi và hy vọng', 'Khai báo lúc giao hàng — sai lệch được khai báo không bị phạt', 'Trộn với lô khác', 'Đợi có điểm cup trước'] },
      { prompt: 'Sai lệch không khai báo bị phát hiện sau đó…', options: ['Cũng không sao', 'Bị xử lý như một ngoại lệ nghiêm trọng', 'Bị thu một khoản phí nhỏ', 'Bị bỏ qua'] },
    ],
  },
  D7: {
    lessonTitle: 'Phiếu chấm điểm, tranh chấp, chấm lại độc lập, quyền rút lui, không bị trả đũa',
    bodyMd: `
Bạn có quyền yêu cầu bản sao mọi phiếu chấm điểm cà phê của bạn. Bạn có quyền khiếu nại một điểm số. Bạn có quyền yêu cầu một Q-Grader độc lập chấm lại, do công ty chịu chi phí. Nếu khoản giá sàn bị chậm quá {{policy.floorSlaMissDays}} ngày so với cam kết, bạn có quyền bán cho nơi khác. Và không ai được trả đũa bạn vì đã dùng các quyền này.

Đây là quyền theo hợp đồng, không phải ân huệ. Việc dùng quyền không thay đổi cách lô tiếp theo của bạn được đối xử.
    `,
    items: [
      { prompt: 'Việc Q-Grader độc lập chấm lại cho nông dân do ai trả tiền?', options: ['Nông dân', 'Công ty', 'Người thu gom', 'Không ai — không có quyền này'] },
      { prompt: 'Nếu khoản giá sàn chậm quá {{policy.floorSlaMissDays}} ngày so với cam kết, bạn có thể…', options: ['Không làm gì', 'Bán cho nơi khác', 'Chỉ được phàn nàn', 'Phải nộp phạt'] },
    ],
  },
  D8: {
    lessonTitle: 'Chuyển tiếp, hạn chuyển tiền, và quyền kiểm tra',
    bodyMd: `
Người thu gom có nghĩa vụ, không chỉ có lợi nhuận: ít nhất {{policy.collectorPassThroughPct}} % phần chia doanh thu phải chuyển tới nông dân, người thu gom giữ lại không quá {{policy.collectorRetainMaxPct}} %, và tiền giá sàn của nông dân phải được chuyển trong vòng {{policy.floorRemitBusinessDays}} ngày làm việc. Lịch này nằm trong Phụ lục C của hợp đồng.

Nông dân có quyền kiểm tra và quyền liên hệ trực tiếp. Tư cách người thu gom cần một bản cam kết chuyển tiếp có chữ ký — một lời xác nhận các điều khoản này, được lưu làm bằng chứng, không phải bài kiểm tra.
    `,
    items: [],
  },
};
