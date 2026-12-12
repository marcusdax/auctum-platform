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

Xác minh nghĩa là gì? Khi nhận hàng, cà phê của bạn được cân, đo độ ẩm theo dải trong hợp đồng, lấy mẫu và niêm phong, rồi đăng ký lô. Xong bước đó là tiền giá sàn thuộc về bạn. Nó không chờ người mua, không chờ điểm cup, không chờ giá tốt.

Phần chia doanh thu là khoản thứ hai, riêng biệt. Lô của bạn được nếm và chấm điểm, điểm quyết định bậc, và bậc quyết định tỷ lệ phần trăm của giá bán cuối cùng trả lại cho bạn khi lô bán cho nhà rang. Việc này có thể mất nhiều tháng. Phần chia có thể nhiều, ít, hoặc bằng không nếu điểm dưới bậc thấp nhất — nhưng nó luôn là khoản thêm, không bao giờ ăn vào tiền giá sàn đã trả.

Nếu có ai — người thu gom, đại lý, bất kỳ ai — nói rằng tiền giá sàn phụ thuộc vào lần bán cuối cùng, điều đó là sai. Người thu gom nhận tiền sàn từ công ty phải chuyển cho bạn trong vòng {{policy.floorRemitBusinessDays}} ngày làm việc.

Hãy giữ biên nhận của mọi lần giao hàng. Biên nhận ghi tiền sàn một dòng riêng và phần chia một dòng riêng, để bạn luôn biết mình đang nhìn khoản nào.

Vì sao có giá sàn? Vì trồng cà phê là gánh rủi ro cả một năm — thời tiết, sâu bệnh, giá cả — trước khi ai trả bạn đồng nào. Giá sàn chấm dứt điều đó ngay ngày cà phê được xác minh: từ lúc đó, rủi ro thị trường được chia với chúng tôi. Phần chia doanh thu là nửa còn lại của lời hứa: khi cà phê bán được giá, phần thêm cũng được chia, thay vì dừng lại ở cổng trại.

Hãy nhớ hình dạng này: hai khoản tiền, hai ngày, hai lý do. Ngày xác minh trả giá sàn. Ngày bán trả phần chia. Ai trộn hai khoản thành một lời hứa mập mờ là đang lấy của bạn.

Một câu để nhớ: giá sàn là quyền bạn đã có khi giao hàng; phần chia là quyền lớn theo điểm số. Giữ chắc khoản thứ nhất, nuôi lớn khoản thứ hai, và đừng để ai gộp chúng thành một lời hứa.

Nếu bạn chỉ nhớ một điều từ bài này, hãy nhớ thứ tự: giao hàng, xác minh, giá sàn — rồi sau đó, bán được, phần chia. Mọi bài khác trong khoá học này đều bám vào thứ tự đó.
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

**Khối lượng tịnh.** Khối lượng bạn được trả tiền, sau khi trừ tạp chất. Hãy cân lô trước khi giao để con số lúc nhận không làm bạn bất ngờ.

**Độ ẩm.** Đo lúc nhận hàng theo dải trong hợp đồng — bài D5 nói kỹ hơn.

**Điểm cup và bậc.** Điểm là trung bình của ba bát, giữ một chữ số thập phân; bậc theo đúng bảng đã công bố. Nếu điểm và bậc trên biên nhận không khớp bảng, hãy hỏi.

**Giá sàn và tiền sàn.** Giá sàn nhân với khối lượng tịnh. Dòng này được chốt lúc xác minh và không đổi về sau.

**Giá bán cuối cùng.** Giá lô thực sự bán cho nhà rang, khi nào bán được. Có thể đến rất lâu sau tiền sàn, và việc chậm đó không thay đổi khoản bạn đã nhận.

**Các khoản khấu trừ.** Từng chi phí hợp đồng cho phép, liệt kê riêng từng dòng, không gộp chung. Một dòng "phí" không rõ ràng là điều cần hỏi.

**Tỷ lệ chia và số tiền của bạn.** Tỷ lệ của bậc áp vào giá bán sau các khoản khấu trừ đã liệt kê.

Ứng dụng cũng hiển thị phép tính mẫu tính từ đúng các giá trị của hợp đồng, để biên nhận trong tay và trên màn hình không bao giờ lệch nhau. Đọc từng dòng, giữ mọi biên nhận, và cứ hỏi — kiểm tra lại chúng tôi chính là mục đích của biên nhận.

Hai thói quen làm biên nhận có sức mạnh. Thứ nhất, giữ mọi biên nhận — giấy hoặc trong ứng dụng — để so vụ này với vụ trước: hái chín hơn, phơi tốt hơn phải thể hiện bằng điểm cao hơn, bậc cao hơn, phần chia lớn hơn. Thứ hai, kiểm tra biên nhận ngay trong ngày nhận, khi con số còn mới.

Nếu một dòng bị thiếu, không rõ, hoặc khác với điều bạn nghe lúc giao hàng, hãy hỏi người thu gom trước, và hỏi trực tiếp công ty nếu câu trả lời không thỏa đáng. Biên nhận là lời hứa bằng văn bản; lời hứa bằng văn bản thì kiểm tra được.

Không việc nào ở đây đòi bạn phải tin lời ai — kể cả chúng tôi, kể cả người thu gom. Biên nhận được xây để từng dòng truy về nguồn: khối lượng về cân lúc nhận, điểm về phiếu chấm, tỷ lệ về bảng bậc trong hợp đồng, số tiền về phép nhân bạn tự làm lại bằng bất kỳ chiếc điện thoại nào. Khi ai đó nói một con số về cà phê của bạn, câu trả lời đúng luôn là: cho tôi xem dòng đó.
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

Việc chấm điểm diễn ra theo một quy trình cố định. Một mẫu nhỏ của lô được rang nhạt — nhạt hơn rang để uống, để rang không che hay tạo ra hương vị — xay, rồi ngâm nước nóng trong các bát giống nhau. Người thử phá lớp váng, vớt bọt, và nếm từng bát bằng thìa, chấm theo từng thuộc tính. Quy trình cố định để cà phê của bạn được so với mọi cà phê khác trong cùng điều kiện.

Ba bát được nếm vì một bát có thể nói dối — một hạt hỏng có thể trốn trong một bát — và điểm là trung bình của ba bát.

Chữ số thập phân đó là tiền. Một lô đạt {{policy.shareTier1Min}}.0 điểm được chia {{policy.shareTier1Pct}} %; cùng lô đó thấp hơn một phần mười điểm chỉ được chia {{policy.shareTier2Pct}} %. Bậc khác nhau trả phần chia khác nhau, vì vậy điểm không bao giờ được làm tròn lên hay xuống — làm tròn ở ranh giới bậc là chuyển tiền trong túi ai đó mà không có hạt cà phê nào đổi chủ.

Bạn luôn có quyền xin xem phiếu chấm từng thuộc tính, không chỉ tổng điểm, và có quyền khiếu nại điểm để được chấm lại độc lập. Bài D4 và D7 nói rõ hai quyền đó.

Một điều nữa điểm số không phải: nó không phải lời phán xét con người bạn. Nó là một phép đo của một lô, trong điều kiện cố định, tại một thời điểm. Điểm thấp vụ này là thông tin — về độ chín lúc hái, về phơi, về sàng lọc — và thông tin chính là thứ đổi con số vụ sau.

Và nếu con số có vẻ sai, bạn không phải chấp nhận trong im lặng: phiếu chấm là của bạn để xem, điểm là của bạn để khiếu nại, và cà phê được lưu mẫu để có thể nếm lại. Một phép đo bạn được phép thách thức là một phép đo bạn có thể tin.

Nếu có ngày bạn được xem một buổi chấm cup, bạn sẽ thấy nó yên tĩnh và có thứ tự đến lạ — không ai nói chuyện, động tác thìa giống nhau, ghi chép xong trước khi ai nêu ý kiến. Sự yên tĩnh đó là lòng tôn trọng cà phê của bạn: quy trình tồn tại để con số cuối cùng do hạt cà phê tự kiếm ra, không phải do người nếm diễn ra.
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

Hình dạng của bảng: một bên là điểm, một bên là tỷ lệ, và tỷ lệ chỉ đổi ở ranh giới bậc. Trong cùng một bậc, một phần mười điểm không đổi gì. Ở ranh giới, một phần mười điểm đổi toàn bộ khoản trả.

Thử tính với số tròn. Giả sử giá bán cuối cùng của lô, sau các khoản khấu trừ đã liệt kê, là 100 đơn vị tiền. Ở bậc cao nhất, bạn nhận {{policy.shareTier1Pct}} % tức {{policy.shareTier1Pct}} đơn vị. Bậc dưới: {{policy.shareTier2Pct}} đơn vị; rồi {{policy.shareTier3Pct}}; rồi {{policy.shareTier4Pct}}; dưới mức thấp nhất thì không có. Giá bán giữ nguyên ở mọi hàng — chỉ có bậc đổi, và chỉ có điểm làm bậc đổi. Với giá bán thật của bạn, nhân với tỷ lệ của bậc là ra dòng phần chia trước khi chúng tôi in.

Ranh giới là chính xác: cùng một lô ngay dưới {{policy.shareTier2Min}} điểm và đúng {{policy.shareTier2Min}} điểm nhận số tiền khác nhau ({{policy.shareTier3Pct}} % so với {{policy.shareTier2Pct}} %). Đó là lý do điểm giữ chữ số thập phân và bạn có quyền yêu cầu chấm lại khi điểm nằm sát ranh giới.

Bậc của bạn được in trên biên nhận cạnh điểm số. Hãy đối chiếu với bảng này mỗi lần. Nếu không khớp, hãy hỏi — biên nhận có để làm việc đó.

Điều đưa một lô lên bảng không phải may mắn. Điểm phản ánh những việc trong tay bạn: hái chín, sàng lọc kỹ, lên men sạch, phơi đúng dải độ ẩm, và khai báo trung thực khi có sai lệch. Một lô lên một bậc trả bạn nhiều hơn trên mỗi đơn vị giá bán — đó là bảng này làm việc cho bạn.

Và nhớ bảng này không phải thang phạt: dưới bậc thấp nhất thì phần chia bằng không, nhưng tiền giá sàn đã là của bạn từ lúc xác minh. Các bậc chỉ quyết định khoản thứ hai — khoản thêm — không bao giờ động vào khoản thứ nhất.

Hãy giữ bảng này ở nơi dễ tìm — nó được in kèm hợp đồng và có trong ứng dụng — và mang ra mỗi khi có biên nhận mới. Năm phút với bảng mỗi vụ là khác biệt giữa việc được người khác báo cà phê của bạn được bao nhiêu, và việc tự mình biết.

Đó là toàn bộ cỗ máy: điểm chọn hàng, hàng chọn tỷ lệ, tỷ lệ chọn phần chia của bạn. Ba bước, đều được in ra, đều kiểm tra được — và bài D5 tiếp theo bắt đầu từ phần công việc làm cho điểm số tăng lên.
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

Vì sao có dải này? Cà phê rời quả chứa rất nhiều nước, và phơi là việc tách nước từ từ. Dừng quá sớm thì nước còn lại nuôi nấm mốc — trong bao, trên tàu, trong kho — và mốc là lỗi không cách nào sửa về sau; lô hôi mốc bị từ chối hoặc xuống bậc. Phơi quá khô thì hai điều xấu xảy ra: hạt mất khối lượng lẽ ra bạn được trả tiền, và chất lượng cup có thể giảm. Dải mục tiêu là vùng hẹp để cà phê bảo quản được, vận chuyển được, và giữ đúng hương vị.

Cách phơi đúng dải: phơi trên sào lưới hoặc bạt sạch, không phơi trên đất; trải mỏng; đảo thường xuyên; che khi mưa và cả khi sương đêm, vì sàn cứ bị ướt lại mỗi tối thì không bao giờ khô xong. Ở Tây Nguyên mưa không chờ ai, nên hãy tính ngày phơi theo dự báo — và nếu thời tiết phá hỏng kế hoạch, hãy khai báo; bài D6 giải thích vì sao khai báo được bảo vệ.

Kiểm tra trong khi phơi: máy đo là tốt nhất; cắn thử và lắc nghe chỉ là ước lượng, không phải phép đo. Và nhớ hướng của tiền: thêm một ngày phơi là bảo hiểm rẻ chống mốc, còn phơi quá dải "cho chắc" là bán đi khối lượng bạn đã trồng ra.

Số đo lúc nhận hàng được cho bạn xem và in trên biên nhận — bạn có thể và nên tự kiểm tra.

Sau khi phơi, cất giữ cà phê như thể phép đo vẫn còn quan trọng, vì nó vẫn quan trọng: kho sạch, khô; bao kê cách mặt đất và cách tường; không để chung với phân bón, nhiên liệu hay hoá chất — cà phê hút mùi từ xung quanh, và mùi hút vào sẽ thành lỗi trong tách. Nếu chờ thu gom lâu, hãy kiểm tra kho sau mỗi trận mưa.

Và lời cuối về sự trung thực: đừng bao giờ làm ẩm lại lô để tăng cân, và đừng trộn lô ướt vào lô khô. Máy đo lúc nhận hàng đọc cả lô, biên nhận in số đo, và lô không đạt dải có thể phơi lại rồi giao lại. Lô bị làm sai thì mất thứ lớn hơn số đo.

Nếu nghe như thêm một yêu cầu nữa, hãy hiểu nó là thêm một lớp bảo vệ: dải được ghi vào hợp đồng để không ai ở bàn nhận hàng có thể tự nghĩ ra một con số khắt khe hơn vào một ngày xấu. Mục tiêu là mục tiêu, in trong hợp đồng và trên biên nhận — chứ không phải điều ai đó nói.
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

Sai lệch là bất cứ điều gì khác so với quy trình thường ngày của lô. Trận mưa làm sân phơi chậm thêm vài ngày. Lần lên men kéo dài vì không xả bồn đúng lúc. Lô trộn thêm giống khác lúc thu hái. Không điều nào tự động là lỗi: cà phê là nông nghiệp, và nhiều sai lệch trung thực vẫn cho cà phê ngon — nhưng phải khai để lô được mô tả đúng như nó là.

Vì sao khai báo được bảo vệ? Vì nền tảng trả tiền cho cái nó xác minh được. Khi bạn khai, sai lệch được ghi vào hồ sơ lô, việc chấm điểm và bán diễn ra với đầy đủ thông tin, và bạn được trả cho đúng cà phê thực tế.

Vì sao giấu đi là ngoại lệ? Vì sai lệch không khai mà bị phát hiện sau — lúc chấm cup, ở phía người mua, trong khiếu nại — khiến lô hàng không còn đúng với giấy tờ của nó. Lúc đó câu hỏi không còn là về cà phê mà là về sự tin cậy, và lô bị tạm giữ trong khi làm rõ.

Cách làm rất đơn giản: lúc giao hàng, nói thẳng điều đã xảy ra, và để nó được ghi lại. Một câu ở bàn nhận hàng không tốn gì. Cũng câu đó bị phát hiện sau nhiều tháng thì tốn kém cho tất cả, bắt đầu từ bạn.

Điều gì không phải sai lệch? Thời tiết bình thường của những ngày bình thường, công việc làm đúng cách đã thống nhất, cà phê đơn giản là bình thường. Khai báo dành cho những lần khác kế hoạch, không phải để khai mọi thứ. Khi phân vân, cứ nói và để hồ sơ quyết định — một câu nói không tốn gì.

Hãy nhớ sự bất đối xứng này và để nó làm việc cho bạn: khai báo thì miễn phí, giấu giếm thì đắt. Người nói thật lúc giao hàng giữ được giá sàn, giữ hồ sơ sạch, và giữ niềm tin khiến lô sau dễ bán hơn. Đó là toàn bộ bài học.

Và nếu người thu gom hay đại lý nào gợi ý giấu một sai lệch "cho dễ làm", thì chính gợi ý đó là sai lệch đáng báo nhất. Hãy báo trực tiếp cho công ty. Kênh luôn mở, và việc dùng nó được bảo vệ.

Nói sớm, nói thẳng, và để hồ sơ gánh phần còn lại. Mỗi người khai báo làm cho lần khai báo của người tiếp theo dễ hơn — hồ sơ đầy những lô trung thực, và lô trung thực là thứ các bậc thưởng cho. Đó là toàn bộ kỹ năng bài này dạy, và nó sẽ giúp bạn qua từng mùa vụ.
    `,
    items: [
      { prompt: 'Lô của bạn bị phơi chậm trong lúc chế biến. Bạn nên…', options: ['Giấu đi và hy vọng', 'Khai báo lúc giao hàng — sai lệch được khai báo không bị phạt', 'Trộn với lô khác', 'Đợi có điểm cup trước'] },
      { prompt: 'Sai lệch không khai báo bị phát hiện sau đó…', options: ['Cũng không sao', 'Bị xử lý như một ngoại lệ nghiêm trọng', 'Bị thu một khoản phí nhỏ', 'Bị bỏ qua'] },
    ],
  },
  D7: {
    lessonTitle: 'Phiếu chấm điểm, tranh chấp, chấm lại độc lập, quyền rút lui, không bị trả đũa',
    bodyMd: `
Bạn có các quyền theo hợp đồng, và bài này liệt kê rõ để bạn dùng. Đây là quyền theo hợp đồng, không phải ân huệ: việc dùng quyền không thay đổi cách lô tiếp theo của bạn được đối xử.

**Phiếu chấm điểm.** Bạn có quyền yêu cầu bản sao mọi phiếu chấm điểm cà phê của bạn — tờ chấm từng thuộc tính đứng sau con số trên biên nhận, không chỉ tổng điểm.

**Khiếu nại.** Bạn có quyền khiếu nại một điểm số. Nêu rõ lô nào và vì sao; khiếu nại được ghi lại và được trả lời.

**Chấm lại độc lập.** Bạn có quyền yêu cầu một Q-Grader độc lập chấm lại, do công ty chịu chi phí. Mẫu lưu của lô bạn tồn tại một phần vì việc này: còn cà phê thật để nếm lại, nên việc chấm lại là một phép đo, không phải cuộc tranh cãi.

**Quyền rút lui.** Nếu khoản giá sàn bị chậm quá {{policy.floorSlaMissDays}} ngày so với cam kết, bạn có quyền bán cho nơi khác. Giá sàn là lời hứa có ngày; lời hứa bị trễ quá ngày đó thì bạn được tự do.

**Không trả đũa.** Không ai được trả đũa bạn vì đã dùng các quyền này — không bằng cách hạ điểm sau này, trì hoãn trả tiền, từ chối lô sau, hay bất kỳ cách kín đáo nào. Nếu nghi bị trả đũa, hãy báo; việc báo cũng được bảo vệ.

Hai thói quen làm các quyền thành thật: giữ mọi biên nhận, vì biên nhận ghi rõ lô, điểm, bậc và ngày; và dùng quyền sớm, vì câu hỏi hỏi ngay khi nhận biên nhận là một cuộc trao đổi, còn hỏi sau cả mùa vụ là một cuộc điều tra.

Cách dùng một quyền, thực tế: hỏi ở bàn nhận hàng, qua ứng dụng, hoặc qua liên hệ trực tiếp của công ty — không chỉ qua người thu gom, vì quyền liên hệ trực tiếp với công ty tự nó cũng là một trong các quyền. Nêu rõ lô và biên nhận, nói rõ bạn đang yêu cầu gì, và giữ lại câu trả lời bạn nhận được.

Khiếu nại hay chấm lại cần thời gian, vì cà phê được nếm lại đúng cách, mù so với mẫu lưu. Trong lúc đó, tiền giá sàn đã là của bạn — một câu hỏi về điểm không bao giờ đe doạ giá sàn. Sự tách biệt đó là cố ý: bạn không bao giờ phải chọn giữa được trả tiền và được lắng nghe.

Hãy giữ bài này cùng nơi với biên nhận. Đa số các vụ bạn sẽ không cần đến nó — đa số lô được xác minh suôn sẻ, chấm điểm công bằng và trả tiền đúng hẹn. Các quyền dành cho vụ gặp trục trặc, và chúng mạnh nhất trong tay người đã biết chúng từ trước khi vụ đó đến.

Không quyền nào là ân huệ, và không quyền nào là lời đe doạ. Đó là các điều khoản chúng tôi tự yêu cầu bị giữ — hãy ghi chúng lại cùng biên nhận của bạn, và bắt chúng tôi giữ đúng.
    `,
    items: [
      { prompt: 'Việc Q-Grader độc lập chấm lại cho nông dân do ai trả tiền?', options: ['Nông dân', 'Công ty', 'Người thu gom', 'Không ai — không có quyền này'] },
      { prompt: 'Nếu khoản giá sàn chậm quá {{policy.floorSlaMissDays}} ngày so với cam kết, bạn có thể…', options: ['Không làm gì', 'Bán cho nơi khác', 'Chỉ được phàn nàn', 'Phải nộp phạt'] },
    ],
  },
  D8: {
    lessonTitle: 'Chuyển tiếp, hạn chuyển tiền, và quyền kiểm tra',
    bodyMd: `
Người thu gom có nghĩa vụ, không chỉ có lợi nhuận. Bài này dành cho người thu gom — và cho nông dân, những người cần biết chính xác người thu gom nợ mình điều gì. Lịch này nằm trong Phụ lục C của hợp đồng.

**Chuyển tiếp.** Ít nhất {{policy.collectorPassThroughPct}} % phần chia doanh thu phải chuyển tới nông dân đã làm ra lô đó; người thu gom giữ lại không quá {{policy.collectorRetainMaxPct}} %. Phần chia là tiền của nông dân đi qua tay bạn, không phải doanh thu của bạn chờ khấu trừ.

**Chuyển tiền đúng hạn.** Tiền giá sàn của nông dân phải được chuyển trong vòng {{policy.floorRemitBusinessDays}} ngày làm việc kể từ khi người thu gom nhận từ công ty. Giữ tiền quá hạn không phải là chậm — đó là vi phạm, và biên nhận của nông dân ghi rõ các ngày để chứng minh.

**Kiểm tra và liên hệ.** Nông dân có quyền kiểm tra việc chuyển tiếp trên chính lô của mình và quyền liên hệ trực tiếp với công ty — không qua kênh do người thu gom kiểm soát.

Tư cách người thu gom cần một bản cam kết chuyển tiếp có chữ ký — một lời xác nhận các điều khoản này, được lưu làm bằng chứng, không phải bài kiểm tra. Khi ký, bạn xác nhận đã hiểu các tỷ lệ, hạn chuyển tiền và quyền kiểm tra, và sẽ hoạt động trong các giới hạn đó. Chữ ký được lưu cùng các giá trị của hợp đồng tại thời điểm ký.

Bài này không có câu hỏi kiểm tra: bản cam kết chính là sự đánh giá. Đọc kỹ nghĩa vụ, ký khi bạn thực sự đồng ý, và giữ sổ sách sao cho một cuộc kiểm tra chỉ là một buổi chiều bình thường.

Với nông dân đọc bài này: phần của bạn là kiểm tra. Biên nhận ghi ngày tiền sàn được chuyển và phần chia đã chuyển tiếp; hợp đồng ghi các tỷ lệ và hạn chót. Nếu tiền hoặc ngày không khớp, bạn có thể hỏi trực tiếp công ty — bạn không bao giờ cần sự cho phép của người thu gom để hỏi về chính cà phê của mình.

Với người thu gom: người thu gom tồn tại lâu là người có sổ sách sạch nhất. Chuyển tiền đúng hạn, chuyển tiếp đúng tỷ lệ, giữ bằng chứng. Quyền kiểm tra không phải lời đe doạ treo trên người làm tốt; nó là thứ phân biệt họ với người làm sai.

Chữ ký khép lại vòng tròn mà cả khoá học mở ra: tiền chuyển hai lần, mọi dòng đều được ghi lại, và mọi dòng đều có thể kiểm tra — bởi nông dân, bởi công ty, bởi kiểm toán mà không ai trong hai bên chọn. Ký, giữ bản của bạn, và sẵn sàng chào đón một cuộc kiểm tra.

Tiền chuyển hai lần; mọi dòng đều được ghi lại; mọi dòng đều có thể kiểm tra. Chừng nào ba câu đó còn đúng, cả khoá học này đã làm đúng việc của nó — và biên nhận trong tay nông dân chính là bằng chứng, vụ này sang vụ khác.
    `,
    items: [],
  },
};
