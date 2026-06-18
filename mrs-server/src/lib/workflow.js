const ACTIVE_ORDER_STATUSES = [
  "待派单",
  "待接单",
  "待报价",
  "待支付",
  "待线下确认",
  "维修中"
];

const FINISHED_ORDER_STATUSES = ["待评价", "已完成", "已取消"];

const FAULT_CATALOG = {
  "水电维修": [
    {
      value: "water-stop",
      label: "没水了",
      keywords: ["没水", "停水", "不出水"],
      guides: [
        "请先确认同楼层或相邻房间是否同时停水，先排除区域停水。",
        "若是热水端没水，请先检查热水余额或设备是否断电。",
        "可先查看角阀是否被误关，再提交报修。"
      ]
    },
    {
      value: "leakage",
      label: "漏水渗水",
      keywords: ["漏水", "渗水", "滴水", "冒水"],
      guides: [
        "建议先关闭就近阀门，避免持续漏水扩大影响。",
        "请尽量描述漏点位置，例如水龙头、软管、阀门或下水位置。"
      ]
    },
    {
      value: "power-off",
      label: "跳闸没电",
      keywords: ["跳闸", "没电", "断电"],
      guides: [
        "请先检查配电箱空气开关是否跳闸，并确认是否有大功率设备同时使用。",
        "如仅部分插座或灯具异常，请记录具体位置，便于师傅判断线路问题。"
      ]
    },
    {
      value: "lamp-fail",
      label: "灯具不亮",
      keywords: ["灯", "照明", "不亮"],
      guides: [
        "可先确认墙面开关和插座电源是否正常。",
        "如仅单个灯具不亮，建议拍摄灯具位置或型号。"
      ]
    },
    {
      value: "aircon-check",
      label: "空调异常初检",
      keywords: ["空调", "制冷", "制热", "外机"],
      guides: [
        "请先确认遥控器电量和供电是否正常。",
        "若有报码或滴水现象，请一并描述，便于前期排查。"
      ]
    }
  ],
  "木工维修": [
    {
      value: "door-lock",
      label: "门锁异常",
      keywords: ["门锁", "锁", "打不开", "关不上"],
      guides: [
        "请先确认门体是否错位、锁舌是否卡住。",
        "不要反复强行扭动门锁，避免锁体进一步损坏。"
      ]
    },
    {
      value: "cabinet-loose",
      label: "柜门松动",
      keywords: ["柜门", "合页", "抽屉", "滑道"],
      guides: [
        "可先确认是否只是螺丝松动或合页脱落。",
        "建议拍清故障位置，避免继续用力开合。"
      ]
    },
    {
      value: "drainage-help",
      label: "疏通辅助",
      keywords: ["疏通", "堵塞", "下水"],
      guides: [
        "请先确认是否只是表层堵塞，避免将异物继续冲入管道。",
        "如有返水，请及时停止继续用水。"
      ]
    }
  ],
  "热水维修": [
    {
      value: "no-hot-water",
      label: "没热水",
      keywords: ["没热水", "热水", "不热"],
      guides: [
        "请先确认热水余额或电费是否充足。",
        "请检查热水设备电源和阀门是否开启。"
      ]
    },
    {
      value: "water-temp-error",
      label: "水温异常",
      keywords: ["忽冷忽热", "过热", "水温"],
      guides: [
        "请先记录是持续偏冷还是忽冷忽热，便于判断阀芯或控制器问题。"
      ]
    }
  ],
  "直饮水维修": [
    {
      value: "purifier-no-water",
      label: "直饮水不出水",
      keywords: ["不出水", "饮水机", "净水"],
      guides: [
        "可先确认设备是否断电、是否缺水。",
        "若面板有报码，请拍照上传。"
      ]
    },
    {
      value: "purifier-alert",
      label: "滤芯报警",
      keywords: ["报警", "滤芯", "报码"],
      guides: [
        "请先记录报警内容或指示灯状态。",
        "若提示滤芯寿命到期，请暂停使用并等待处理。"
      ]
    }
  ],
  "门禁维修": [
    {
      value: "access-card-fail",
      label: "刷卡无响应",
      keywords: ["刷卡", "门禁", "无响应"],
      guides: [
        "请先确认校园卡状态是否正常。",
        "可拍摄门禁面板或指示灯状态，便于提前排查。"
      ]
    },
    {
      value: "access-always-open",
      label: "门禁常开",
      keywords: ["常开", "关不上", "门禁常开"],
      guides: [
        "请先确认门体是否被异物卡住。",
        "如涉及宿舍门禁安全问题，请优先描述影响范围。"
      ]
    }
  ],
  "绿化": [
    {
      value: "green-maintenance",
      label: "绿化养护",
      keywords: ["绿化", "树木", "草坪", "白蚁"],
      guides: [
        "请先描述具体地点、植物类型和异常现象。"
      ]
    }
  ],
  "消防维修": [
    {
      value: "fire-device",
      label: "消防设施异常",
      keywords: ["消防", "烟感", "喷淋", "报警"],
      guides: [
        "如涉及消防报警或喷淋误动作，请第一时间说明现场安全情况。"
      ]
    }
  ]
};

const GUIDE_RULES = Object.entries(FAULT_CATALOG).flatMap(([tradeName, options]) =>
  options.flatMap((option) =>
    option.guides.map((text) => ({
      keywords: option.keywords || [],
      trades: [tradeName],
      text
    }))
  )
);

const SELF_CHECK_GUIDE = [
  {
    category: "宿舍门禁故障",
    icon: "🚪",
    tradeKeywords: ["门禁维修"],
    faultKeywords: ["刷卡", "门禁", "access-card", "access-always", "无响应", "常开"],
    items: [
      {
        title: "门禁刷不开怎么办？",
        content: "考虑到宿舍安全问题，宿舍门禁系统不能使用 NFC！使用一卡通刷不开时请联系本栋宿舍一站式生活辅导员，用对应门锁备用钥匙开门，并在\"武设后勤\"公众号报修。\n\n特别提示：由于门禁系统由专人维修，需要耐心等待 2-3 个工作日。"
      }
    ]
  },
  {
    category: "宿舍用电故障",
    icon: "⚡",
    tradeKeywords: ["水电维修"],
    faultKeywords: ["跳闸", "没电", "灯具", "不亮", "空调", "power-off", "lamp-fail", "aircon-check", "断电", "电"],
    items: [
      {
        title: "照明电（电灯）断电怎样处理？",
        content: "照明电断电分如下五种情况，请结合自身情况依次排查：\n\n（1）在本楼栋一楼购电机上查询电费是否用完；\n\n（2）检查宿舍门口电表箱内空开是否均处于合闸（向上）状态。若有空开处于断开（向下）状态，请勿直接复位。应先逐一排查室内电器、插线板及插座等是否存在短路情况，再进行合闸操作。\n\n（3）查看宿舍外墙本宿舍的前往本栋宿舍楼购电机查询是否恶载断电，如果提示照明线路恶载请在\"五色智慧校园\"小程序写明原因申请恢复供电，待辅导员审批通过当天下午五点依次恢复供电（工作日内）。\n\n（4）如果提示水用完请充值水费即可恢复供电。宿舍水费用完，不会停水，但会停止供应照明电进行提示。\n\n（5）如排查不是以上四种情况，需联系本楼栋水电工师傅看是否配电房跳闸。\n\n水电工师傅联系方式：\n方文君 13212779056（水陆斋C1、春华斋C7、秋实斋C8、明德楼T9、希言楼T8、咏归楼T7、八佾楼T10、图书馆、美术馆）\n陈洪山 15071276205（春半斋C2、更新斋C9、寒烟斋、得一堂、大学生创业中心T12、大师班T13、临湖轩T11）\n邓慧聪 18062691021（如熏斋C3、蒹葭斋C4、新禾斋C5、老圃斋C6、后勤楼、十号楼、大学生活动中心、校医务室、陶艺馆、泵房、污水站、垃圾处理站、和光楼T1、九思楼T4、忘荃楼T2、鹤鸣楼T3）"
      },
      {
        title: "空调电断电了怎么处理？",
        content: "分如下四种情况：\n\n（1）在本楼栋一楼购电机上查询空调电费是否用完，查询时请在对应宿舍号后加 1，比如 5101 宿舍查询空调电请在购电机上输入 51011；\n\n（2）检查宿舍门口电表箱内空开是否均处于合闸（向上）状态。若有空开处于断开（向下）状态，请勿直接复位。应先逐一排查宿舍阳台区域直饮水设备、空调等电器或者插座是否存在短路情况，再进行合闸操作；\n\n（3）查看宿舍外墙本宿舍的前往本栋宿舍楼购电机查询是否恶载断电，如果提示照明线路恶载请在\"五色智慧校园\"小程序写明原因申请恢复供电，待辅导员审批通过当天下午五点依次恢复供电（工作日内）。\n\n（4）如排查不是以上三种情况，需联系本楼栋水电工师傅看是否配电房跳闸。\n\n水电工师傅联系方式：\n方文君 13212779056（水陆斋C1、春华斋C7、秋实斋C8、明德楼T9、希言楼T8、咏归楼T7、八佾楼T10、图书馆、美术馆）\n陈洪山 15071276205（春半斋C2、更新斋C9、寒烟斋、得一堂、大学生创业中心T12、大师班T13、临湖轩T11）\n邓慧聪 18062691021（如熏斋C3、蒹葭斋C4、新禾斋C5、老圃斋C6、后勤楼、十号楼、大学生活动中心、校医务室、陶艺馆、泵房、污水站、垃圾处理站、和光楼T1、九思楼T4、忘荃楼T2、鹤鸣楼T3）"
      },
      {
        title: "为什么会恶载断电？",
        content: "宿舍区已全面接入智能水电管理系统，对违规电器具备精准识别能力。即热式、持续加热类及大功率违规电器均禁止使用，系统不是只看功率大小，而是直接认电器类型，一旦检测到违规，会自动断电保护。"
      },
      {
        title: "显示恶载断电如何处理？",
        content: "请在\"五色智慧校园\"小程序写明原因申请恢复供电，待辅导员审批通过当天下午五点依次恢复供电（工作日内）。"
      }
    ]
  },
  {
    category: "宿舍自来用水故障",
    icon: "💧",
    tradeKeywords: ["水电维修"],
    faultKeywords: ["没水", "停水", "漏水", "渗水", "water-stop", "leakage", "堵塞", "爆裂", "淹水"],
    items: [
      {
        title: "宿舍出现管道堵塞怎么办？",
        content: "若宿舍面池、地漏、便池、马桶等出现堵塞情况，可由后勤维修人员上门疏通。请通过公众号选择对应工种进行报修。\n\n建议卫生间放置垃圾桶，厕纸丢入垃圾桶内，避免引起堵塞。同时可定期使用管道疏通剂，及时清理管道内毛发等杂物，预防堵塞。\n\n水电工师傅联系方式：\n方文君 13212779056（水陆斋C1、春华斋C7、秋实斋C8、明德楼T9、希言楼T8、咏归楼T7、八佾楼T10、图书馆、美术馆）\n陈洪山 15071276205（春半斋C2、更新斋C9、寒烟斋、得一堂、大学生创业中心T12、大师班T13、临湖轩T11）\n邓慧聪 18062691021（如熏斋C3、蒹葭斋C4、新禾斋C5、老圃斋C6、后勤楼、十号楼、大学生活动中心、校医务室、陶艺馆、泵房、污水站、垃圾处理站、和光楼T1、九思楼T4、忘荃楼T2、鹤鸣楼T3）"
      },
      {
        title: "宿舍漏水、发霉怎么办？",
        content: "宿舍如存在漏水、发霉等情况，请立即在\"武设后勤\"公众号报修，后勤保障处将组织专业人员上门踏勘，确认维修时间及期间注意事项。"
      }
    ]
  },
  {
    category: "宿舍生活设施故障",
    icon: "🔧",
    tradeKeywords: ["直饮水维修", "水电维修"],
    faultKeywords: ["直饮水", "滤芯", "空调", "purifier", "aircon", "不出水", "报警"],
    items: [
      {
        title: "直饮水机出现故障怎么办？",
        content: "宿舍直饮水机故障请在报修工种中选择\"直饮水\"，由于直饮机为专用设备，需专业人员维修，目前每周一、周四安排维保人员来校维修，请耐心等待上门处理。"
      },
      {
        title: "直饮水机水管爆管了怎么办？",
        content: "请立即联系本楼栋水电工师傅安排值班人员上门关闭水阀。\n\n水电工师傅联系方式：\n方文君 13212779056（水陆斋C1、春华斋C7、秋实斋C8、明德楼T9、希言楼T8、咏归楼T7、八佾楼T10、图书馆、美术馆）\n陈洪山 15071276205（春半斋C2、更新斋C9、寒烟斋、得一堂、大学生创业中心T12、大师班T13、临湖轩T11）\n邓慧聪 18062691021（如熏斋C3、蒹葭斋C4、新禾斋C5、老圃斋C6、后勤楼、十号楼、大学生活动中心、校医务室、陶艺馆、泵房、污水站、垃圾处理站、和光楼T1、九思楼T4、忘荃楼T2、鹤鸣楼T3）"
      },
      {
        title: "空调出现故障（打不开）如何处理？",
        content: "如果空调不能开机，自查是否空调线路恶载断电，查看直饮水机能否正常供电，如果不能请在\"五色智慧校园\"小程序写明原因申请恢复供电，待辅导员审批通过当天下午五点依次恢复供电（工作日内）。排除以上可能请在\"武设后勤\"公众号报修故障，关注工单动态，等待师傅上门处理即可。"
      },
      {
        title: "空调不制冷/不制热怎么办？",
        content: "【不制冷】检查遥控器设置，确认模式为\"制冷\"（雪花图标），温度设置低于室温（建议 24-26℃），风速调至中高挡；查看空调过滤网是否堵塞（打开空调室内机面板，取出过滤网，若有灰尘、毛发，用清水冲洗晾干后重新安装）；若室内机出风口无冷风，或外机无运转声音，可能是压缩机故障、制冷剂不足，需要专业维修，请在报修时说明\"不制冷\"及排查情况。\n\n【不制热】检查遥控器设置，确认模式为\"制热\"（太阳图标），温度设置高于室温（建议 20-22℃）；部分空调制热时会有\"化霜\"过程，期间外机可能停止运转，室内不出风，等待 5-10 分钟后再观察；若仍不制热，排查过滤网是否堵塞，无堵塞则报修，说明\"不制热\"及具体现象。"
      },
      {
        title: "公共吹风机出故障怎么办？",
        content: "联系方式：马师傅 19919800955"
      },
      {
        title: "学校晾晒区在哪？",
        content: "C1栋：S、M两面6楼均设有晒衣平台\nC2–C7栋：2楼连廊及6楼阳台均设有晒衣平台；另C2栋靠近校园路面一侧绿化带设有晾晒区\nC8栋：楼栋外设有晾晒区\nC9栋：外卖柜右侧区域设有晾晒区"
      }
    ]
  },
  {
    category: "宿舍硬件家具故障",
    icon: "🪚",
    tradeKeywords: ["木工维修"],
    faultKeywords: ["门锁", "柜门", "松动", "door-lock", "cabinet-loose", "家具", "门窗"],
    items: [
      {
        title: "门窗无法正常开关、松动、玻璃破损怎么办？",
        content: "根据故障类型，避免强行操作，及时报修。门窗无法正常开关，首先检查门窗轨道是否有杂物，清理轨道内杂物，尝试开关；若门窗框架松动、变形、玻璃破损，请在报修系统选择\"木工类\"，并说明故障现象。\n\n木工师傅联系方式：\n曹中意 13377862938（如熏斋C3、蒹葭斋C4、秋实斋C8、更新斋C9、寒烟斋、后勤楼、明德楼T9、希言楼T8、咏归楼T7、八佾楼T10、鹤鸣楼T3、和光楼T1、忘荃楼T2、九思楼T4、大学生活动中心）\n黄传德 18007182688（水陆斋C1、春半斋C2、新禾斋C5、老圃斋C6、春华斋C7、十号楼、临湖轩T11、得一堂、大学生创业中心T12、大师班T13、图书馆、美术馆）"
      },
      {
        title: "墙面、地面破损怎么办？",
        content: "根据破损程度，做好临时处理，及时提交报修。\n\n若墙面轻微掉皮（面积较小），清理掉落的墙皮，避免灰尘扩散；若墙面开裂，禁止触碰开裂部位，报修时说明\"墙面开裂/掉皮\"，标注位置及破损程度。\n\n若瓷砖脱落，捡起脱落的瓷砖（妥善保存，便于维修时重新粘贴），清理地面残留的水泥、胶水，防止绊倒；若瓷砖破损（碎片散落），清理碎片，报修时说明\"地面瓷砖破损/脱落\"，禁止在破损瓷砖区域剧烈踩踏，避免破损扩大。"
      },
      {
        title: "被关在寝室/卫生间出不来了怎么办？",
        content: "请立即联系本栋楼木工师傅解决。\n\n木工师傅联系方式：\n曹中意 13377862938（如熏斋C3、蒹葭斋C4、秋实斋C8、更新斋C9、寒烟斋、后勤楼、明德楼T9、希言楼T8、咏归楼T7、八佾楼T10、鹤鸣楼T3、和光楼T1、忘荃楼T2、九思楼T4、大学生活动中心）\n黄传德 18007182688（水陆斋C1、春半斋C2、新禾斋C5、老圃斋C6、春华斋C7、十号楼、临湖轩T11、得一堂、大学生创业中心T12、大师班T13、图书馆、美术馆）"
      }
    ]
  },
  {
    category: "特种设备故障",
    icon: "🛗",
    tradeKeywords: ["水电维修"],
    faultKeywords: ["电梯", "被困", "跳闸", "没电", "漏水", "没水", "power-off", "leakage", "water-stop", "lamp-fail", "aircon-check"],
    items: [
      {
        title: "电梯无法使用/被困电梯怎么办？",
        content: "保持冷静，切勿惊慌！电梯内有应急通话装置（通常在电梯控制面板上），按下装置联系后勤值班人员或物业，说明被困位置（电梯位置、楼层）；禁止强行扒开电梯门、攀爬电梯顶部，避免坠落、夹伤等安全事故；等待专业人员救援，救援期间听从工作人员指挥，切勿擅自行动。"
      }
    ]
  },
  {
    category: "其他情况",
    icon: "📱",
    tradeKeywords: ["木工维修"],
    faultKeywords: ["疏通", "drainage", "门锁", "柜门", "door-lock", "cabinet-loose"],
    items: [
      {
        title: "手机/耳机等个人物品掉进床缝怎么办？",
        content: "联系本楼栋的木工师傅上门解决。建议后期可自备少许缝隙塞海绵避免再发生此类情况。\n\n木工师傅联系方式：\n曹中意 13377862938（如熏斋C3、蒹葭斋C4、秋实斋C8、更新斋C9、寒烟斋、后勤楼、明德楼T9、希言楼T8、咏归楼T7、八佾楼T10、鹤鸣楼T3、和光楼T1、忘荃楼T2、九思楼T4、大学生活动中心）\n黄传德 18007182688（水陆斋C1、春半斋C2、新禾斋C5、老圃斋C6、春华斋C7、十号楼、临湖轩T11、得一堂、大学生创业中心T12、大师班T13、图书馆、美术馆）"
      }
    ]
  }
];

function sortByDateDesc(list, field = "createdAt") {
  return [...(list || [])].sort((left, right) => new Date(right?.[field] || 0) - new Date(left?.[field] || 0));
}

function getWorkload(orders, technicianId) {
  return (orders || []).filter(
    (item) => !item.deletedAt && item.assigneeId === technicianId && ACTIVE_ORDER_STATUSES.includes(item.status)
  ).length;
}

function getFaultCatalog() {
  return Object.fromEntries(
    Object.entries(FAULT_CATALOG).map(([tradeName, options]) => [
      tradeName,
      options.map((item) => ({
        value: item.value,
        label: item.label,
        guides: [...item.guides]
      }))
    ])
  );
}

function getFaultOptions(tradeName = "") {
  return (FAULT_CATALOG[tradeName] || []).map((item) => ({
    value: item.value,
    label: item.label,
    guides: [...item.guides]
  }));
}

function getGuides(text = "", tradeName = "", faultType = "") {
  const sourceText = String(text || "").trim();
  const normalizedFaultType = String(faultType || "").trim();
  const guides = [];
  const fault = (FAULT_CATALOG[tradeName] || []).find(
    (item) => item.value === normalizedFaultType || item.label === normalizedFaultType
  );

  if (fault) {
    guides.push(...fault.guides);
  }

  GUIDE_RULES.forEach((rule) => {
    const tradeMatched = !tradeName || !rule.trades || rule.trades.includes(tradeName);
    const keywordMatched = sourceText && rule.keywords.some((keyword) => sourceText.includes(keyword));
    if (tradeMatched && keywordMatched) {
      guides.push(rule.text);
    }
  });

  return [...new Set(guides)].slice(0, 6);
}

function getSelfCheckGuide(tradeName = "", faultTypeLabel = "", faultTypeKey = "") {
  let result = SELF_CHECK_GUIDE;
  if (tradeName) {
    result = result.filter((section) =>
      section.tradeKeywords.some((keyword) => tradeName.includes(keyword) || keyword.includes(tradeName))
    );
  }
  const faultText = [faultTypeLabel, faultTypeKey].filter(Boolean).join(" ");
  if (faultText) {
    const faultFiltered = result.filter((section) =>
      section.faultKeywords.some((keyword) => faultText.includes(keyword) || keyword.includes(faultText))
    );
    if (faultFiltered.length) {
      result = faultFiltered;
    }
  }
  return result;
}

function inferUrgency(input = {}) {
  const text = [input.title, input.description, input.faultTypeLabel, input.faultTypeKey, input.tradeName]
    .filter(Boolean)
    .join(" ");
  const criticalKeywords = ["漏电", "短路", "起火", "爆裂", "大面积淹水", "化粪池", "污水外溢", "消防", "火警", "全楼", "全层"];
  const urgentKeywords = ["漏水", "渗水", "停水", "没水", "堵塞", "热水", "门锁", "刷卡", "不出水", "报警", "跳闸", "没电", "断电", "烟感", "喷淋", "门禁", "空调"];
  if (criticalKeywords.some((keyword) => text.includes(keyword))) {
    return "特急";
  }
  if (urgentKeywords.some((keyword) => text.includes(keyword))) {
    return "紧急";
  }
  return "一般";
}

function annotateMaterials(db) {
  const categoryMap = Object.fromEntries((db.materialCategories || []).map((item) => [item.id, item.name]));
  const supplierMap = Object.fromEntries((db.suppliers || []).map((item) => [item.id, item.name]));

  return (db.materials || []).map((item) => {
    const stock = Number(item.stock || 0);
    const lockedStock = Number(item.lockedStock || 0);
    let alertStatus = "正常";
    if (stock <= Number(item.minStock || 0)) {
      alertStatus = "库存不足";
    } else if (stock >= Number(item.maxStock || 0)) {
      alertStatus = "库存积压";
    }

    return {
      ...item,
      categoryName: item.categoryName || categoryMap[item.categoryId] || "未分类",
      supplierName: item.supplierName || supplierMap[item.supplierId] || "校园后勤物资中心",
      stock,
      lockedStock,
      availableStock: Math.max(0, stock - lockedStock),
      stockValue: Number((stock * Number(item.price || 0)).toFixed(2)),
      alertStatus
    };
  });
}

function isFinishedOrder(order) {
  return FINISHED_ORDER_STATUSES.includes(order.status);
}

function getEnabledTechnicianIds(db) {
  return new Set(
    (db.accounts || [])
      .filter((item) => item.appRole === "technician" && item.enabled && item.technicianId)
      .map((item) => item.technicianId)
  );
}

function findBestTechnician(order, technicians, orders) {
  return [...(technicians || [])]
    .map((item) => ({
      ...item,
      workload: Number(item.workload ?? getWorkload(orders, item.id) ?? 0),
      lastAssignedAt: item.lastAssignedAt || ""
    }))
    .sort((left, right) => {
      if (Number(right.primaryMatched) !== Number(left.primaryMatched)) {
        return Number(right.primaryMatched) - Number(left.primaryMatched);
      }
      if (Number(right.regionMatched) !== Number(left.regionMatched)) {
        return Number(right.regionMatched) - Number(left.regionMatched);
      }
      if (Number(right.tradeMatched) !== Number(left.tradeMatched)) {
        return Number(right.tradeMatched) - Number(left.tradeMatched);
      }
      if (left.workload !== right.workload) {
        return left.workload - right.workload;
      }
      const lastDiff = new Date(left.lastAssignedAt || 0).getTime() - new Date(right.lastAssignedAt || 0).getTime();
      if (lastDiff !== 0) {
        return lastDiff;
      }
      return Number(right.rating || 0) - Number(left.rating || 0);
    })[0] || null;
}

function computeTechnicianMetrics(orders, technicianId) {
  const acceptedOrders = (orders || []).filter((item) => item.assigneeId === technicianId && item.acceptedAt);
  const responseValues = acceptedOrders
    .map((item) => Math.max(0, Math.round((new Date(item.acceptedAt) - new Date(item.createdAt)) / 60000)))
    .filter((item) => Number.isFinite(item));
  const completedOrders = (orders || []).filter((item) => item.assigneeId === technicianId && item.completedAt);
  const repairValues = completedOrders
    .map((item) => {
      const start = new Date(item.paidAt || item.paymentConfirmedAt || item.acceptedAt || item.createdAt).getTime();
      const end = new Date(item.completedAt).getTime();
      return Number.isNaN(start) || Number.isNaN(end) ? null : Math.max(0, Math.round((end - start) / 60000));
    })
    .filter((item) => Number.isFinite(item));
  const ratingValues = completedOrders
    .filter((item) => item.evaluation)
    .map((item) => Number(item.evaluation.averageRating || item.evaluation.rating || 0))
    .filter(Boolean);

  const avg = (list) => list.length ? Number((list.reduce((sum, value) => sum + value, 0) / list.length).toFixed(1)) : 0;

  return {
    responseCount: responseValues.length,
    avgResponseMinutes: avg(responseValues),
    completedCount: completedOrders.length,
    avgRepairMinutes: avg(repairValues),
    ratingCount: ratingValues.length,
    averageScore: avg(ratingValues)
  };
}

function computeDashboard(db) {
  const orders = (db.workOrders || []).filter((item) => !item.deletedAt);
  const materials = annotateMaterials(db);
  const completedOrders = orders.filter((item) => item.status === "已完成");
  const responseMinutes = orders
    .filter((item) => item.acceptedAt)
    .map((item) => Math.max(0, Math.round((new Date(item.acceptedAt) - new Date(item.createdAt)) / 60000)));
  const avgResponseMinutes = responseMinutes.length
    ? Math.round(responseMinutes.reduce((sum, value) => sum + value, 0) / responseMinutes.length)
    : 0;

  const satisfactionList = completedOrders
    .filter((item) => item.evaluation)
    .map((item) => Number(item.evaluation.averageRating || item.evaluation.rating) || 0)
    .filter(Boolean);

  const hotTrades = Object.entries(
    orders.reduce((result, item) => {
      const key = item.tradeName || "未分类工种";
      result[key] = (result[key] || 0) + 1;
      return result;
    }, {})
  )
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count);

  const regionHeatmap = Object.entries(
    orders.reduce((result, item) => {
      const key = item.regionName || "未分区";
      result[key] = (result[key] || 0) + 1;
      return result;
    }, {})
  )
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count);

  const enabledTechnicianIds = getEnabledTechnicianIds(db);
  const technicianLoads = (db.technicians || [])
    .filter((item) => enabledTechnicianIds.has(item.id))
    .map((item) => ({
      ...item,
      workload: getWorkload(orders, item.id)
    }))
    .sort((left, right) => right.workload - left.workload || Number(right.rating || 0) - Number(left.rating || 0));

  const lowStock = materials.filter((item) => item.alertStatus !== "正常");
  const onTimeResponseCount = orders.filter((item) => {
    if (!item.acceptedAt) return false;
    const minutes = Math.max(0, Math.round((new Date(item.acceptedAt) - new Date(item.createdAt)) / 60000));
    const limit = item.urgency === "特急"
      ? Number((db.settings || {}).urgentResponseSlaMinutes || 15)
      : Number((db.settings || {}).responseSlaMinutes || 30);
    return minutes <= limit;
  }).length;

  const technicianScores = (db.technicians || [])
    .filter((item) => enabledTechnicianIds.has(item.id))
    .map((technician) => ({
      id: technician.id,
      name: technician.name,
      tradeName: technician.tradeName || "",
      ...computeTechnicianMetrics(orders, technician.id)
    }))
    .sort((left, right) => {
      if (right.averageScore !== left.averageScore) return right.averageScore - left.averageScore;
      if (right.completedCount !== left.completedCount) return right.completedCount - left.completedCount;
      return left.avgResponseMinutes - right.avgResponseMinutes;
    });

  const monthlyMap = {};
  orders.forEach((item) => {
    const month = (item.createdAt || "").slice(0, 7);
    if (month) {
      monthlyMap[month] = (monthlyMap[month] || 0) + 1;
    }
  });
  const monthlyTrend = Object.entries(monthlyMap)
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12);

  const statusMap = {};
  const allStatuses = ["待派单", "待接单", "待报价", "待支付", "待线下确认", "维修中", "待评价", "已完成", "已取消"];
  allStatuses.forEach((s) => { statusMap[s] = 0; });
  orders.forEach((item) => {
    const key = item.status || "";
    if (statusMap[key] !== undefined) {
      statusMap[key] = (statusMap[key] || 0) + 1;
    }
  });
  const statusDistribution = allStatuses
    .map((status) => ({ status, count: statusMap[status] || 0 }))
    .filter((item) => item.count > 0);

  return {
    overview: {
      totalOrders: orders.length,
      activeOrders: orders.filter((item) => !isFinishedOrder(item)).length,
      completedOrders: orders.filter((item) => item.status === "已完成").length,
      waitingReview: orders.filter((item) => item.status === "待评价").length,
      pendingDispatch: orders.filter((item) => item.status === "待派单").length,
      waitingAccept: orders.filter((item) => item.status === "待接单").length,
      pendingQuote: orders.filter((item) => item.status === "待报价").length,
      inProgress: orders.filter((item) => item.status === "维修中").length,
      pendingMaterialRequests: (db.materialRequests || []).filter((item) => item.status === "待审核").length,
      pendingPayment: orders.filter((item) => ["待支付", "待线下确认"].includes(item.status)).length,
      deletedOrders: (db.workOrders || []).filter((item) => item.deletedAt).length,
      completionRate: orders.length ? Math.round((completedOrders.length / orders.length) * 100) : 0,
      avgResponseMinutes,
      responseSlaRate: responseMinutes.length ? Math.round((onTimeResponseCount / responseMinutes.length) * 100) : 0,
      satisfaction: satisfactionList.length
        ? Number((satisfactionList.reduce((sum, value) => sum + value, 0) / satisfactionList.length).toFixed(1))
        : 0
    },
    hotTrades: hotTrades.slice(0, 6),
    regionHeatmap: regionHeatmap.slice(0, 8),
    technicianLoads,
    lowStock,
    technicianScores,
    recentFeedback: sortByDateDesc(
      completedOrders
        .filter((item) => item.evaluation)
        .map((item) => ({
          orderId: item.id,
          orderNo: item.orderNo,
          reporterName: item.reporterName,
          rating: item.evaluation.averageRating || item.evaluation.rating,
          comment: item.evaluation.comment,
          createdAt: item.evaluation.createdAt || item.evaluation.submittedAt
        }))
    ).slice(0, 6),
    monthlyTrend,
    statusDistribution
  };
}

module.exports = {
  ACTIVE_ORDER_STATUSES,
  FAULT_CATALOG,
  FINISHED_ORDER_STATUSES,
  GUIDE_RULES,
  SELF_CHECK_GUIDE,
  annotateMaterials,
  computeDashboard,
  findBestTechnician,
  getEnabledTechnicianIds,
  getFaultCatalog,
  getFaultOptions,
  getGuides,
  getSelfCheckGuide,
  getWorkload,
  inferUrgency,
  isFinishedOrder,
  sortByDateDesc
};