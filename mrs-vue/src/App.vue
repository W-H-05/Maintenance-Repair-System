<template>
  <div v-if="!loggedIn" class="login-shell">
    <div class="login-card">
      <div class="login-brand">
        <div class="brand-mark">MRS</div>
        <h1>校园维修管理后台</h1>
        <p>管理师生报修、自动派单、材料出入库与维修时效</p>
      </div>
      <div class="login-form">
        <div class="input-group">
          <span class="input-icon">&#128100;</span>
          <input v-model.trim="auth.form.username" type="text" placeholder="请输入管理员账号" />
        </div>
        <div class="input-group">
          <span class="input-icon">&#128274;</span>
          <input v-model.trim="auth.form.password" type="password" placeholder="请输入管理员密码" @keyup.enter="submitLogin" />
        </div>
        <button class="login-btn" :disabled="loading" @click="submitLogin">{{ loading ? "登录中..." : "登 录 后 台" }}</button>
      </div>
      <p v-if="error" class="error-banner">{{ error }}</p>
    </div>
  </div>

  <div v-else class="app-shell">
    <aside class="sidebar">
      <div class="sidebar-head">
        <div class="brand-mark small">MRS</div>
        <div>
          <h2>后勤维修中台</h2>
        </div>
      </div>
      <nav class="menu-list">
        <button
          v-for="item in visibleMenus"
          :key="item.key"
          class="menu-item"
          :class="{ active: activeMenu === item.key }"
          @click="switchMenu(item.key)"
        >
          <span>{{ item.label }}</span>
        </button>
      </nav>
      <div class="sidebar-footer">
        <div class="sidebar-footer-head">
          <strong>派单模式</strong>
          <span>{{ state.settings.autoDispatch ? "自动派单" : "手动派单" }}</span>
        </div>
        <div class="dispatch-switch">
          <button
            class="dispatch-chip"
            :class="{ active: state.settings.autoDispatch }"
            :disabled="saving"
            @click="saveDispatchMode(true)"
          >
            自动派单
          </button>
          <button
            class="dispatch-chip"
            :class="{ active: !state.settings.autoDispatch }"
            :disabled="saving"
            @click="saveDispatchMode(false)"
          >
            手动派单
          </button>
        </div>
      </div>
    </aside>

    <main class="content-shell">
      <header class="topbar">
        <div>
          <h1>{{ currentMenu.label }}</h1>
        </div>
        <div class="topbar-actions">
          <button class="ghost-btn" @click="refreshAll">刷新数据</button>
          <button class="danger-btn" @click="handleLogout">退出登录</button>
        </div>
      </header>

      <p v-if="error" class="error-banner">{{ error }}</p>

      <section v-if="activeMenu === 'dashboard'" class="stack-page">
        <div class="summary-grid">
          <article class="summary-card hero-card">
            <span>工单总量</span>
            <strong>{{ state.dashboard.overview.totalOrders || 0 }}</strong>
            <small>当前未完成 {{ state.dashboard.overview.activeOrders || 0 }} 单，已完成 {{ state.dashboard.overview.completedOrders || 0 }} 单</small>
          </article>
          <article class="summary-card">
            <span>平均响应时长</span>
            <strong>{{ state.dashboard.overview.avgResponseMinutes || 0 }} 分钟</strong>
            <small>按进入维修中的工单统计平均响应耗时</small>
          </article>
          <article class="summary-card">
            <span>待出库审核</span>
            <strong>{{ state.dashboard.overview.pendingMaterialRequests || 0 }}</strong>
            <small>待支付 {{ state.dashboard.overview.pendingPayment || 0 }} 单</small>
          </article>
          <article class="summary-card">
            <span>服务评分</span>
            <strong>{{ state.dashboard.overview.satisfaction || 0 }}</strong>
            <small>后台当前删除工单 {{ state.dashboard.overview.deletedOrders || 0 }} 条</small>
          </article>
        </div>

        <div class="double-grid">
          <article class="panel-card fixed-box">
            <div class="card-head">
              <h3>故障热度</h3>
              <span>按工种统计</span>
            </div>
            <div class="ranking-list">
              <div v-for="item in state.dashboard.hotTrades" :key="item.name" class="ranking-row">
                <strong>{{ item.name }}</strong>
                <span>{{ item.count }} 单</span>
              </div>
              <div v-if="!state.dashboard.hotTrades.length" class="empty-block">暂无工种数据</div>
            </div>
          </article>

          <article class="panel-card fixed-box">
            <div class="card-head">
              <h3>师傅负载</h3>
              <span>自动派单参考</span>
            </div>
            <div class="ranking-list">
              <div v-for="item in state.dashboard.technicianLoads" :key="item.id" class="ranking-row">
                <strong>{{ item.name }} / {{ item.tradeName }}</strong>
                <span>{{ item.workload }} 单</span>
              </div>
              <div v-if="!state.dashboard.technicianLoads.length" class="empty-block">暂无师傅负载数据</div>
            </div>
          </article>
        </div>

        <div class="double-grid">
          <article class="panel-card fixed-box">
            <div class="card-head">
              <h3>库存预警</h3>
              <span>低于最小值或高于最大值</span>
            </div>
            <div class="ranking-list">
              <div v-for="item in state.dashboard.lowStock" :key="item.id" class="ranking-row two-line">
                <div>
                  <strong>{{ item.name }}</strong>
                  <small>{{ item.categoryName }} / {{ item.alertStatus }}</small>
                </div>
                <span>{{ item.stock }} {{ item.unit }}</span>
              </div>
              <div v-if="!state.dashboard.lowStock.length" class="empty-block">暂无库存预警</div>
            </div>
          </article>

          <article class="panel-card fixed-box">
            <div class="card-head">
              <h3>最新评价</h3>
              <span>工单完成后的反馈</span>
            </div>
            <div class="ranking-list">
              <div v-for="item in state.dashboard.recentFeedback" :key="item.orderId" class="ranking-row two-line">
                <div>
                  <strong><button class="text-btn order-link" @click="openOrderPage(item.orderId, 'dashboard')">{{ item.orderNo }}</button></strong>
                  <small>{{ item.reporterName }} · {{ item.averageRating || item.rating }} 星</small>
                </div>
                <span>{{ item.comment || '已提交评价' }}</span>
              </div>
              <div v-if="!state.dashboard.recentFeedback.length" class="empty-block">暂无评价记录</div>
            </div>
          </article>
        </div>

        <div class="double-grid">
          <article class="panel-card fixed-box">
            <div class="card-head">
              <h3>区域热度</h3>
              <span>按区域统计报修量</span>
            </div>
            <div class="tag-wrap">
              <span v-for="item in state.dashboard.regionHeatmap" :key="item.name" class="tag-chip">{{ item.name }} · {{ item.count }}</span>
            </div>
          </article>
          <article class="panel-card fixed-box">
            <div class="card-head">
              <h3>系统通知</h3>
              <span>含派单、转单、领料、完成等通知</span>
            </div>
            <div class="notice-list">
              <div v-for="item in state.notifications" :key="item.id" class="notice-item">
                <strong>{{ item.title }}</strong>
                <p>{{ item.content }}</p>
                <small>{{ formatTime(item.createdAt) }}</small>
              </div>
              <div v-if="!state.notifications.length" class="empty-block">暂无通知记录</div>
            </div>
          </article>
        </div>

        <div class="charts-section">
          <div class="double-grid">
            <article class="panel-card chart-card">
              <div class="card-head">
                <h3>📊 工种报修分布</h3>
                <span>按工种统计报修数量</span>
              </div>
              <div class="chart-body"><canvas id="chartTradeBar"></canvas></div>
            </article>
            <article class="panel-card chart-card">
              <div class="card-head">
                <h3>📈 月度报修趋势</h3>
                <span>近12个月报修量变化</span>
              </div>
              <div class="chart-body"><canvas id="chartMonthlyLine"></canvas></div>
            </article>
          </div>
          <div class="triple-grid">
            <article class="panel-card chart-card">
              <div class="card-head">
                <h3>🥧 工单状态分布</h3>
                <span>当前各状态工单占比</span>
              </div>
              <div class="chart-body"><canvas id="chartStatusPie"></canvas></div>
            </article>
            <article class="panel-card chart-card">
              <div class="card-head">
                <h3>👷 师傅工单负载</h3>
                <span>各师傅当前工单量</span>
              </div>
              <div class="chart-body"><canvas id="chartTechPie"></canvas></div>
            </article>
            <article class="panel-card chart-card">
              <div class="card-head">
                <h3>🏫 区域报修分布</h3>
                <span>按区域统计报修量</span>
              </div>
              <div class="chart-body"><canvas id="chartRegionBar"></canvas></div>
            </article>
          </div>
        </div>
      </section>

      <section v-else-if="orderMenus.includes(activeMenu)" class="stack-page">
        <article class="panel-card">
          <div class="card-head between">
            <div>
              <h3>{{ activeMenu === 'activeOrders' ? '未完成工单' : '已完成工单' }}</h3>
              <span>列表只展示简要信息，点击工单号进入详细页查看完整过程</span>
            </div>
            <button class="ghost-btn" @click="loadOrders">查询</button>
          </div>
          <div class="filter-grid">
            <label>
              <span>关键词</span>
              <input v-model.trim="orderState.filters.keyword" type="text" placeholder="工单号 / 标题 / 描述" />
            </label>
            <label>
              <span>师生</span>
              <input v-model.trim="orderState.filters.reporterKeyword" type="text" placeholder="姓名 / 学号 / 联系方式" />
            </label>
            <label>
              <span>师傅</span>
              <select v-model="orderState.filters.technicianId">
                <option value="">全部师傅</option>
                <option v-for="item in technicianAccounts" :key="item.id" :value="item.technicianId">{{ item.name }} / {{ item.tradeName }}</option>
              </select>
            </label>
            <label>
              <span>区域</span>
              <select v-model="orderState.filters.regionId">
                <option value="">全部区域</option>
                <option v-for="item in state.regions" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </label>
            <label>
              <span>工种</span>
              <select v-model="orderState.filters.tradeId">
                <option value="">全部工种</option>
                <option v-for="item in state.trades" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </label>
            <label>
              <span>状态</span>
              <select v-model="orderState.filters.status">
                <option value="">全部状态</option>
                <option v-for="item in orderStatusOptions" :key="item" :value="item">{{ item }}</option>
              </select>
            </label>
            <label>
              <span>开始时间</span>
              <input v-model="orderState.filters.dateFrom" type="date" />
            </label>
            <label>
              <span>结束时间</span>
              <input v-model="orderState.filters.dateTo" type="date" />
            </label>
          </div>
        </article>

        <article class="panel-card">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>工单号</th>
                  <th>标题</th>
                  <th>报修人</th>
                  <th>工种</th>
                  <th>区域</th>
                  <th>师傅</th>
                  <th>紧急程度</th>
                  <th>状态</th>
                  <th>费用</th>
                  <th>{{ activeMenu === 'completedOrders' ? '完成时间' : '响应时效' }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in orderState.items" :key="item.id">
                  <td><button class="text-btn order-link" @click="openOrderPage(item.id, activeMenu)">{{ item.orderNo }}</button></td>
                  <td>{{ item.title }}</td>
                  <td>{{ item.reporterName }}</td>
                  <td>{{ item.tradeName }}</td>
                  <td>{{ item.regionName }}</td>
                  <td>{{ item.assigneeName || '待派单' }}</td>
                  <td><span class="urgency-tag" :class="'urgency-' + urgencyClass(item.urgency)">{{ item.urgency }}</span></td>
                  <td><span class="status-pill" :class="statusClass(item.status)">{{ item.status }}</span></td>
                  <td>{{ formatMoney(item.fee) }}</td>
                  <td>{{ activeMenu === 'completedOrders' ? orderFinishText(item) : orderResponseText(item) }}</td>
                </tr>
                <tr v-if="!orderState.items.length">
                  <td colspan="10"><div class="empty-block">暂无工单</div></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="pager-row">
            <button class="ghost-btn" :disabled="orderState.page <= 1" @click="changeOrderPage(orderState.page - 1)">上一页</button>
            <span>第 {{ orderState.page }} / {{ orderState.totalPages || 1 }} 页，共 {{ orderState.total }} 条</span>
            <button class="ghost-btn" :disabled="orderState.page >= orderState.totalPages" @click="changeOrderPage(orderState.page + 1)">下一页</button>
          </div>
        </article>
      </section>

      <section v-else-if="activeMenu === 'orderManagement'" class="stack-page">
        <article class="panel-card">
          <div class="card-head between">
            <div>
              <h3>支付订单</h3>
              <span>仅展示已生成支付订单号的记录，0 元工单不产生订单。点击工单号查看详情，退款由师生端发起申请，此处审核处理。</span>
            </div>
            <button class="ghost-btn" @click="loadPaymentOrders">查询</button>
          </div>
          <div class="filter-grid">
            <label>
              <span>关键词</span>
              <input v-model.trim="paymentOrderState.filters.keyword" type="text" placeholder="订单号 / 交易号 / 工单号 / 报修人" />
            </label>
            <label>
              <span>支付状态</span>
              <select v-model="paymentOrderState.filters.status">
                <option value="">全部</option>
                <option value="待支付">待支付</option>
                <option value="已支付">已支付</option>
                <option value="免单">免单</option>
                <option value="支付超时">支付超时</option>
              </select>
            </label>
            <label>
              <span>开始时间</span>
              <input v-model="paymentOrderState.filters.dateFrom" type="date" />
            </label>
            <label>
              <span>结束时间</span>
              <input v-model="paymentOrderState.filters.dateTo" type="date" />
            </label>
          </div>
        </article>

        <article class="panel-card">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>订单号</th>
                  <th>微信交易号</th>
                  <th>关联工单</th>
                  <th>报修人</th>
                  <th>金额</th>
                  <th>支付状态</th>
                  <th>退款状态</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in paymentOrderState.items" :key="item.id">
                  <td><span class="mono-text">{{ item.outTradeNo }}</span></td>
                  <td><span class="mono-text">{{ item.transactionId || '-' }}</span></td>
                  <td><button class="text-btn order-link" @click="openOrderPage(item.workOrderId, 'orderManagement')">{{ item.workOrderNo }}</button></td>
                  <td>{{ item.reporterName }}</td>
                  <td>{{ formatMoney(item.amount) }}</td>
                  <td><span class="status-pill" :class="paymentStatusClass(item.state)">{{ item.state }}</span></td>
                  <td>
                    <span v-if="item.refundStatus === 'success'" class="status-pill refund-success">已退款</span>
                    <span v-else-if="item.refundStatus === 'processing'" class="status-pill refund-processing">退款中</span>
                    <span v-else-if="item.refundStatus" class="status-pill refund-failed">{{ item.refundStatus }}</span>
                    <span v-else-if="item.refundRequest && item.refundRequest.status === '待审核'" class="status-pill refund-processing">待审核</span>
                    <span v-else-if="item.refundRequest && item.refundRequest.status === '已驳回'" class="status-pill refund-failed">已驳回</span>
                    <span v-else class="subtle-text">-</span>
                  </td>
                  <td>{{ formatTime(item.createdAt) }}</td>
                  <td>
                    <template v-if="item.refundRequest && item.refundRequest.status === '待审核'">
                      <button class="ghost-btn compact-btn" style="margin-right:4px" @click="approveRefund(item)">通过</button>
                      <button class="ghost-btn compact-btn" @click="rejectRefund(item)">驳回</button>
                    </template>
                    <span v-else class="subtle-text">-</span>
                  </td>
                </tr>
                <tr v-if="!paymentOrderState.items.length">
                  <td colspan="9"><div class="empty-block">暂无支付订单</div></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="pager-row">
            <button class="ghost-btn" :disabled="paymentOrderState.page <= 1" @click="changePaymentOrderPage(paymentOrderState.page - 1)">上一页</button>
            <span>第 {{ paymentOrderState.page }} / {{ paymentOrderState.totalPages || 1 }} 页，共 {{ paymentOrderState.total }} 条</span>
            <button class="ghost-btn" :disabled="paymentOrderState.page >= paymentOrderState.totalPages" @click="changePaymentOrderPage(paymentOrderState.page + 1)">下一页</button>
          </div>
        </article>
      </section>

      <section v-else-if="activeMenu === 'orderDetail'" class="stack-page">
        <article v-if="orderDetail" class="panel-card detail-page">
          <div class="card-head between detail-page-head">
            <div class="detail-title-group">
              <button class="ghost-btn compact-btn" @click="backToOrderList">返回列表</button>
              <div>
                <h3>{{ orderDetail.orderNo }}</h3>
                <span>{{ orderDetail.title }}</span>
              </div>
            </div>
            <span class="status-pill" :class="statusClass(orderDetail.status)">{{ orderDetail.status }}</span>
          </div>

          <div class="detail-grid detail-grid-wide">
            <div><strong>报修人</strong><span>{{ orderDetail.reporterName }}</span></div>
            <div><strong>联系方式</strong><span>{{ orderDetail.contact }}</span></div>
            <div><strong>紧急程度</strong><span><span class="urgency-tag" :class="'urgency-' + urgencyClass(orderDetail.urgency)">{{ orderDetail.urgency }}</span></span></div>
            <div><strong>区域</strong><span>{{ orderDetail.regionName }}</span></div>
            <div><strong>地点</strong><span>{{ orderDetail.locationText }}</span></div>
            <div><strong>工种</strong><span>{{ orderDetail.tradeName }}</span></div>
            <div><strong>故障类型</strong><span>{{ orderDetail.faultTypeLabel || '未选择' }}</span></div>
            <div><strong>师傅</strong><span>{{ orderDetail.assigneeName || '待派单' }}</span></div>
            <div v-if="orderDetail.transferFromName"><strong>转单来源</strong><span class="transfer-origin">{{ orderDetail.transferFromName }} 转单</span></div>
            <div><strong>费用</strong><span>{{ formatMoney(orderDetail.fee) }}</span></div>
            <div><strong>支付状态</strong><span>{{ orderDetail.paymentStatus }}</span></div>
            <div v-if="orderDetail.paymentRecord && orderDetail.paymentRecord.outTradeNo"><strong>订单号</strong><span class="mono-text">{{ orderDetail.paymentRecord.outTradeNo }}</span></div>
            <div v-if="orderDetail.paymentRecord && orderDetail.paymentRecord.transactionId"><strong>微信交易号</strong><span class="mono-text">{{ orderDetail.paymentRecord.transactionId }}</span></div>
            <div><strong>创建时间</strong><span>{{ formatTime(orderDetail.createdAt) }}</span></div>
            <div><strong>完工时间</strong><span>{{ formatTime(orderDetail.completedAt) }}</span></div>
            <div><strong>评价截止</strong><span>{{ formatTime(orderDetail.reviewDeadlineAt) }}</span></div>
            <div class="full-span"><strong>响应时效</strong><span>{{ orderResponseText(orderDetail) }}</span></div>
          </div>

          <div class="detail-block">
            <strong>报修描述</strong>
            <p>{{ orderDetail.description }}</p>
          </div>

          <div v-if="orderDetail.status === '待派单'" class="detail-block action-card">
            <strong>手动派单</strong>
            <div class="inline-form">
              <select v-model="dispatchSelections[orderDetail.id]">
                <option value="">请选择师傅</option>
                <option v-for="item in technicianChoices(orderDetail)" :key="item.id" :value="item.id">{{ item.name }} / {{ item.tradeName }}</option>
              </select>
              <button class="primary-btn" @click="submitDispatch(orderDetail)">派单</button>
            </div>
          </div>

          <div class="detail-actions">
            <button v-if="canConfirmOfflinePayment(orderDetail)" class="primary-btn" @click="confirmOfflinePayment(orderDetail)">确认线下支付</button>
            <button v-if="canWaivePayment(orderDetail)" class="ghost-btn" @click="waivePayment(orderDetail)">设为 0 元</button>
            <button v-if="canCloseOrder(orderDetail)" class="primary-btn" @click="closeOrder(orderDetail)">直接归档</button>
            <button class="danger-btn" @click="deleteOrder(orderDetail)">删除工单</button>
          </div>

          <div v-if="orderDetail.paymentRecord || orderDetail.reviewDeadlineAt || orderDetail.paymentDeadlineAt" class="detail-block service-note">
            <strong>支付与评价流转</strong>
            <p>支付状态：{{ orderDetail.paymentStatus }}</p>
            <p>支付方式：{{ orderDetail.paymentRecord?.channel || '微信支付（模拟）' }}</p>
            <p v-if="orderDetail.paymentDeadlineAt">支付截止：{{ formatTime(orderDetail.paymentDeadlineAt) }}</p>
            <p>交易单号：{{ orderDetail.paymentRecord?.transactionId || '-' }}</p>
            <p>线上支付完成或后台确认线下到账后，工单会自动进入维修中。</p>
            <p>若用户一周内未评价，系统会在截止时间后自动结单。</p>
          </div>

          <div v-if="orderDetail.evaluation" class="detail-block">
            <div class="card-head between compact-head">
              <div>
                <strong>服务评价</strong>
                <span>综合评分 {{ orderDetail.evaluation.averageRating || orderDetail.evaluation.rating || 0 }} 分</span>
              </div>
            </div>
            <div class="detail-grid">
              <div v-for="item in evaluationItems(orderDetail.evaluation)" :key="item.label"><strong>{{ item.label }}</strong><span>{{ item.value }} 星</span></div>
            </div>
            <div class="tag-wrap" v-if="(orderDetail.evaluation.tags || []).length">
              <span v-for="item in orderDetail.evaluation.tags" :key="item" class="tag-chip">{{ item }}</span>
            </div>
            <p v-if="orderDetail.evaluation.comment">{{ orderDetail.evaluation.comment }}</p>
          </div>

          <div class="image-section image-section-two">
            <div>
              <strong>报修图片</strong>
              <div class="image-grid">
                <img v-for="(item, index) in orderDetail.images || []" :key="'a-' + index" :src="item" alt="报修图" />
                <div v-if="!(orderDetail.images || []).length" class="empty-block">暂无报修图片</div>
              </div>
            </div>
            <div>
              <strong>完工图片</strong>
              <div class="image-grid">
                <img v-for="(item, index) in orderDetail.completionPhotos || []" :key="'b-' + index" :src="item" alt="完工图" />
                <div v-if="!(orderDetail.completionPhotos || []).length" class="empty-block">暂无完工图片</div>
              </div>
            </div>
          </div>

          <div class="detail-block">
            <div class="card-head between compact-head">
              <div>
                <strong>师生 / 师傅消息记录</strong>
                <span>所有沟通都会留存在工单里</span>
              </div>
              <span class="status-pill status-muted">{{ chatMessages(orderDetail).length }} 条</span>
            </div>
            <div class="chat-log">
              <div v-for="item in chatMessages(orderDetail)" :key="item.id" class="chat-entry" :class="chatEntryClass(item)">
                <div class="chat-entry-head">
                  <strong>{{ chatSenderLabel(item) }}</strong>
                  <small>{{ formatTime(item.createdAt) }}</small>
                </div>
                <p v-if="item.text">{{ item.text }}</p>
                <div v-if="(item.images || []).length" class="image-grid image-grid-compact">
                  <img v-for="(image, index) in item.images" :key="item.id + '-' + index" :src="image" alt="聊天图片" />
                </div>
              </div>
              <div v-if="!chatMessages(orderDetail).length" class="empty-block">当前还没有聊天记录</div>
            </div>
          </div>

          <div class="detail-block">
            <strong>工单日志</strong>
            <div class="notice-list slim">
              <div v-for="item in orderDetail.logs || []" :key="item.id" class="notice-item">
                <strong>{{ item.type }} / {{ item.actor }}</strong>
                <p>{{ item.message }}</p>
                <small>{{ formatTime(item.createdAt) }}</small>
              </div>
            </div>
          </div>
        </article>
        <article v-else class="panel-card">
          <div class="empty-block">请选择工单查看详情</div>
        </article>
      </section>
      <section v-else-if="activeMenu === 'approvals'" class="stack-page">
        <article class="panel-card">
          <div class="card-head between">
            <div>
              <h3>领料审批</h3>
              <span>库存已锁定，审核仅影响出库单状态，不阻塞师傅先行维修</span>
            </div>
            <button class="ghost-btn" @click="refreshBootstrap">刷新审批列表</button>
          </div>
          <div class="approval-list">
            <div v-for="item in pendingMaterialRequests" :key="item.id" class="approval-card">
              <div class="approval-head">
                <div>
                  <button class="text-btn order-link" @click="openOrderPage(item.orderId, 'approvals')">{{ item.orderNo }}</button>
                  <p>{{ item.technicianName }} · {{ item.reason }}</p>
                </div>
                <span class="status-pill status-warn">{{ item.status }}</span>
              </div>
              <div class="line-list">
                <div v-for="line in item.lines" :key="line.id" class="line-row">
                  <span>{{ line.materialName }} / {{ line.model }}</span>
                  <span>{{ line.quantity }} {{ line.unit }}</span>
                </div>
              </div>
              <div class="detail-actions">
                <button class="primary-btn" @click="approveRequest(item)">审批通过</button>
                <button class="danger-btn" @click="rejectRequest(item)">驳回申请</button>
              </div>
            </div>
            <div v-if="!pendingMaterialRequests.length" class="empty-block">当前没有待审批领料申请</div>
          </div>
        </article>
      </section>

      <section v-else-if="activeMenu === 'materials'" class="stack-page">
        <div class="double-grid">
          <article class="panel-card">
            <div class="card-head">
              <h3>库存列表</h3>
              <span>支持新增、编辑和库存预警管理</span>
            </div>
            <div class="table-wrap small">
              <table class="data-table compact">
                <thead>
                  <tr>
                    <th>物料</th>
                    <th>类别</th>
                    <th>库存</th>
                    <th>预警</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in state.materials" :key="item.id">
                    <td>{{ item.name }} / {{ item.model }}</td>
                    <td>{{ item.categoryName }}</td>
                    <td>{{ item.stock }} {{ item.unit }}</td>
                    <td>{{ item.alertStatus }}</td>
                    <td><button class="text-btn" @click="editMaterial(item)">编辑</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>

          <article class="panel-card">
            <div class="card-head">
              <h3>物料操作</h3>
              <span>新增物料、手工入库、手工出库</span>
            </div>
            <div class="tab-row">
              <button v-for="tab in materialTabs" :key="tab.key" class="tab-btn" :class="{ active: materialTab === tab.key }" @click="materialTab = tab.key">{{ tab.label }}</button>
            </div>

            <!-- 新增物料 -->
            <div v-if="materialTab === 'add'">
              <div class="form-grid two-column">
                <label><span>物料名称</span><input v-model.trim="materialForm.name" type="text" placeholder="请输入物料名称" /></label>
                <label><span>规格型号</span><input v-model.trim="materialForm.model" type="text" placeholder="请输入规格型号" /></label>
                <label><span>单位</span><input v-model.trim="materialForm.unit" type="text" placeholder="例如：个、米、升" /></label>
                <label><span>单价</span><input v-model.number="materialForm.price" type="number" min="0" placeholder="请输入单价" /></label>
                <label>
                  <span>类别</span>
                  <select v-model="materialForm.categoryId">
                    <option v-for="item in state.materialCategories" :key="item.id" :value="item.id">{{ item.name }}</option>
                  </select>
                </label>
                <label>
                  <span>供应商</span>
                  <input v-model.trim="materialForm.supplierName" type="text" placeholder="默认校园后勤物资中心，其他可手填" />
                </label>
                <label><span>最小库存</span><input v-model.number="materialForm.minStock" type="number" min="0" placeholder="库存预警下限" /></label>
                <label><span>最大库存</span><input v-model.number="materialForm.maxStock" type="number" min="0" placeholder="库存预警上限" /></label>
              </div>
              <div class="detail-actions">
                <button class="primary-btn" @click="saveMaterial">{{ materialForm.id ? '更新物料' : '保存物料' }}</button>
                <button class="ghost-btn" @click="resetMaterialForm">重置</button>
              </div>
            </div>

            <!-- 手工入库 -->
            <div v-if="materialTab === 'inbound'">
              <div class="form-grid two-column">
                <label>
                  <span>物料</span>
                  <select v-model="inboundForm.materialId">
                    <option v-for="item in state.materials" :key="item.id" :value="item.id">{{ item.name }}</option>
                  </select>
                </label>
                <label><span>数量</span><input v-model.number="inboundForm.quantity" type="number" min="1" placeholder="请输入入库数量" /></label>
                <label><span>单价</span><input v-model.number="inboundForm.price" type="number" min="0" placeholder="请输入单价" /></label>
                <label>
                  <span>供应商</span>
                  <input v-model.trim="inboundForm.supplierName" type="text" placeholder="默认校园后勤物资中心，其他可手填" />
                </label>
                <label class="full-span"><span>备注</span><input v-model.trim="inboundForm.remark" type="text" placeholder="入库备注信息" /></label>
              </div>
              <div class="detail-actions">
                <button class="primary-btn" @click="submitInbound">确认入库</button>
              </div>
            </div>

            <!-- 手工出库 -->
            <div v-if="materialTab === 'outbound'">
              <div class="form-grid two-column">
                <label>
                  <span>物料</span>
                  <select v-model="outboundForm.materialId">
                    <option v-for="item in state.materials" :key="item.id" :value="item.id">{{ item.name }}</option>
                  </select>
                </label>
                <label><span>数量</span><input v-model.number="outboundForm.quantity" type="number" min="1" placeholder="请输入出库数量" /></label>
                <label class="full-span"><span>出库原因</span><input v-model.trim="outboundForm.reason" type="text" placeholder="例如：损坏报废、盘点调整" /></label>
              </div>
              <div class="detail-actions">
                <button class="ghost-btn" @click="submitOutbound">确认出库</button>
              </div>
            </div>
          </article>
        </div>

        <article class="panel-card">
          <div class="card-head between">
            <div>
              <h3>出入库记录</h3>
              <span>所有入库、领料出库和手工出库都会保留记录</span>
            </div>
          </div>
          <div class="table-wrap small">
            <table class="data-table compact">
              <thead>
                <tr>
                  <th>物料</th>
                  <th>类型</th>
                  <th>审核状态</th>
                  <th>库存状态</th>
                  <th>数量</th>
                  <th>单价</th>
                  <th>原因 / 备注</th>
                  <th>工单</th>
                  <th>操作人</th>
                  <th>时间</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in state.stockRecords" :key="item.id">
                  <td>{{ item.materialName }}</td>
                  <td><span class="status-pill" :class="item.type === '入库' ? 'status-ok' : 'status-warn'">{{ item.type }}</span></td>
                  <td><span class="status-pill" :class="approvalStatusClass(item)">{{ approvalStatusText(item) }}</span></td>
                  <td><span class="status-pill" :class="stockStateClass(item)">{{ stockStateText(item) }}</span></td>
                  <td>{{ item.quantity }}</td>
                  <td>{{ formatMoney(item.unitPrice) }}</td>
                  <td>{{ item.remark }}</td>
                  <td>
                    <button v-if="item.orderId" class="text-btn order-link" @click="openOrderPage(item.orderId, 'materials')">{{ item.orderNo }}</button>
                    <span v-else>-</span>
                  </td>
                  <td>{{ item.operator }}</td>
                  <td>{{ formatTime(item.createdAt) }}</td>
                </tr>
                <tr v-if="!state.stockRecords.length"><td colspan="10"><div class="empty-block">暂无出入库记录</div></td></tr>
              </tbody>
            </table>
          </div>
        </article>
      </section>
      <section v-else-if="activeMenu === 'accounts'" class="stack-page">
        <article class="panel-card">
          <div class="card-head between">
            <div>
              <h3>账号管理</h3>
              <span>学生、教师、师傅分开分页管理，适合后续大批量账号接入</span>
            </div>
            <div class="tab-row">
              <button v-for="tab in accountTabs" :key="tab.value" class="tab-btn" :class="{ active: accountRole === tab.value }" @click="switchAccountRole(tab.value)">{{ tab.label }}</button>
            </div>
          </div>
          <div class="toolbar-row">
            <input v-model.trim="accountState.keyword" type="text" :placeholder="`搜索${currentAccountTab.label}姓名、${currentAccountTab.value === 'teacher' ? '工号' : '学号'}、手机号`" />
            <button class="ghost-btn" @click="loadAccounts">查询</button>
            <button class="ghost-btn" @click="downloadAccountTemplate">下载模板</button>
            <label class="import-btn-label">
              <button class="ghost-btn" type="button" @click="$refs.importFile.click()">批量导入</button>
              <input ref="importFile" type="file" accept=".xlsx,.xls" style="display:none" @change="handleAccountImport" />
            </label>
          </div>
          <div class="double-grid narrow-gap">
            <div class="panel-card inset-card">
              <div class="table-wrap small">
                <table class="data-table compact">
                  <thead>
                    <tr>
                      <th>姓名</th>
                      <th>登录账号</th>
                      <th>类型</th>
                      <th>部门 / 工种</th>
                      <th>状态</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="item in accountState.items" :key="item.id">
                      <td>{{ item.name }}</td>
                      <td>{{ item.loginAccount }}</td>
                      <td>{{ item.linkedRoleLabel }}</td>
                      <td>{{ item.tradeName || item.department }}</td>
                      <td>{{ item.enabled ? '启用' : '停用' }}</td>
                      <td><button class="text-btn" @click="editAccount(item)">编辑</button></td>
                    </tr>
                    <tr v-if="!accountState.items.length"><td colspan="6"><div class="empty-block">暂无账号</div></td></tr>
                  </tbody>
                </table>
              </div>
              <div class="pager-row">
                <button class="ghost-btn" :disabled="accountState.page <= 1" @click="changeAccountPage(accountState.page - 1)">上一页</button>
                <span>第 {{ accountState.page }} / {{ accountState.totalPages || 1 }} 页，共 {{ accountState.total }} 条</span>
                <button class="ghost-btn" :disabled="accountState.page >= accountState.totalPages" @click="changeAccountPage(accountState.page + 1)">下一页</button>
              </div>
            </div>

            <div class="panel-card inset-card">
              <div class="card-head">
                <h3>{{ accountForm.id ? '编辑账号' : `新增${currentAccountTab.label}` }}</h3>
                <span>{{ accountForm.appRole === 'technician' ? '师傅默认密码为手机号后六位' : (accountForm.userType === 'teacher' ? '教师默认密码为工号后六位' : '学生默认密码为学号后六位') }}</span>
              </div>
              <div class="form-grid two-column">
                <label><span>姓名</span><input v-model.trim="accountForm.name" type="text" placeholder="请输入姓名" /></label>
                <label v-if="accountForm.appRole === 'reporter'"><span>{{ accountForm.userType === 'teacher' ? '工号' : '学号' }}</span><input v-model.trim="accountForm.studentNo" type="text" maxlength="9" :placeholder="`请输入9位${accountForm.userType === 'teacher' ? '工号' : '学号'}`" /></label>
                <label><span>手机号</span><input v-model.trim="accountForm.phone" type="text" maxlength="11" placeholder="请输入11位手机号" /></label>
                <label v-if="accountForm.appRole === 'reporter'">
                  <span>账号类型</span>
                  <select v-model="accountForm.userType">
                    <option value="student">学生</option>
                    <option value="teacher">教师</option>
                  </select>
                </label>
                <label v-if="accountForm.appRole === 'technician'">
                  <span>工种</span>
                  <select v-model="accountForm.tradeId">
                    <option value="">请选择工种</option>
                    <option v-for="item in state.trades" :key="item.id" :value="item.id">{{ item.name }}</option>
                  </select>
                </label>
                <label><span>部门 / 备注</span><input v-model.trim="accountForm.department" type="text" placeholder="请输入部门或备注信息" /></label>
                <label><span>登录密码</span><input v-model.trim="accountForm.password" type="text" :placeholder="accountForm.id ? '不填写则保持原密码' : '不填则使用默认密码'" /></label>
                <label>
                  <span>启用状态</span>
                  <select v-model="accountForm.enabled">
                    <option :value="true">启用</option>
                    <option :value="false">停用</option>
                  </select>
                </label>
              </div>
              <div class="detail-actions">
                <button class="primary-btn" @click="saveAccount">保存账号</button>
                <button class="ghost-btn" @click="resetAccountForm">重置</button>
              </div>
            </div>
          </div>
        </article>
      </section>

      <section v-else-if="activeMenu === 'basic'" class="stack-page">
        <div class="triple-grid">
          <article class="panel-card">
            <div class="card-head"><h3>工种分类</h3><span>报修单与负责人匹配的核心字段</span></div>
            <div class="simple-list">
              <button v-for="item in state.trades" :key="item.id" class="list-button" @click="editTrade(item)">{{ item.name }}<small>{{ item.description || '暂无说明' }}</small></button>
            </div>
            <div class="form-grid">
              <label><span>工种名称</span><input v-model.trim="tradeForm.name" type="text" placeholder="请输入工种名称" /></label>
              <label><span>说明</span><input v-model.trim="tradeForm.description" type="text" placeholder="请输入工种说明" /></label>
            </div>
            <div class="detail-actions">
              <button class="primary-btn" @click="saveTrade">保存工种</button>
              <button class="ghost-btn" @click="resetTradeForm">重置</button>
            </div>
          </article>

          <article class="panel-card">
            <div class="card-head"><h3>区域列表</h3><span>目前预置文档区域，也支持继续扩充</span></div>
            <div class="simple-list">
              <button v-for="item in state.regions" :key="item.id" class="list-button" @click="editRegion(item)">{{ item.name }}<small>{{ item.campus }}</small></button>
            </div>
            <div class="form-grid">
              <label><span>区域名称</span><input v-model.trim="regionForm.name" type="text" placeholder="请输入区域名称" /></label>
              <label><span>所属校区</span><input v-model.trim="regionForm.campus" type="text" placeholder="请输入所属校区" /></label>
              <label><span>排序</span><input v-model.number="regionForm.sort" type="number" min="1" placeholder="请输入排序序号" /></label>
            </div>
            <div class="detail-actions">
              <button class="primary-btn" @click="saveRegion">保存区域</button>
              <button class="ghost-btn" @click="resetRegionForm">重置</button>
            </div>
          </article>

          <article class="panel-card">
            <div class="card-head"><h3>区域负责人</h3><span>可调整负责人、主责区域、关联工种</span></div>
            <div class="simple-list compact-list">
              <div v-for="item in state.regionAssignments" :key="item.id" class="assignment-row">
                <button class="list-button flat" @click="editAssignment(item)">{{ item.regionName }} / {{ item.tradeName || '全部工种' }}<small>{{ item.technicianName }}</small></button>
                <button class="text-btn danger-text" @click="removeAssignment(item)">删除</button>
              </div>
            </div>
            <div class="form-grid">
              <label>
                <span>负责人</span>
                <select v-model="assignmentForm.technicianId">
                  <option value="">请选择师傅</option>
                  <option v-for="item in technicianAccounts" :key="item.id" :value="item.technicianId">{{ item.name }} / {{ item.tradeName }}</option>
                </select>
              </label>
              <label>
                <span>区域</span>
                <select v-model="assignmentForm.regionId">
                  <option value="">请选择区域</option>
                  <option v-for="item in state.regions" :key="item.id" :value="item.id">{{ item.name }}</option>
                </select>
              </label>
              <label>
                <span>工种</span>
                <select v-model="assignmentForm.tradeId">
                  <option value="">全部工种</option>
                  <option v-for="item in state.trades" :key="item.id" :value="item.id">{{ item.name }}</option>
                </select>
              </label>
              <label><span>备注</span><input v-model.trim="assignmentForm.note" type="text" placeholder="请输入备注信息" /></label>
            </div>
            <div class="detail-actions">
              <button class="primary-btn" @click="saveAssignment">保存负责人</button>
              <button class="ghost-btn" @click="resetAssignmentForm">重置</button>
            </div>
          </article>
        </div>
      </section>
      <section v-else-if="activeMenu === 'technicianMetrics'" class="stack-page">
        <div class="double-grid metric-layout">
          <article class="panel-card">
            <div class="card-head between">
              <div>
                <h3>师傅详情列表</h3>
                <span>按响应时效、维修时长、综合评分排序，直观看每位师傅的服务表现</span>
              </div>
              <label class="inline-select">
                <span>排序方式</span>
                <select v-model="metricSortKey">
                  <option value="score">按综合评分</option>
                  <option value="response">按响应时效</option>
                  <option value="repair">按维修时长</option>
                </select>
              </label>
            </div>

            <div class="metric-list">
              <button
                v-for="(item, index) in sortedTechnicianScores"
                :key="item.id"
                type="button"
                class="metric-list-item"
                :class="{ active: selectedTechnicianMetric?.id === item.id }"
                @click="selectTechnicianMetric(item.id)"
              >
                <span class="metric-rank">#{{ index + 1 }}</span>
                <div class="metric-main">
                  <strong>{{ item.name }} / {{ item.tradeName }}</strong>
                  <small>响应 {{ item.avgResponseMinutes || 0 }} 分钟 · 维修 {{ item.avgRepairMinutes || 0 }} 分钟</small>
                </div>
                <div class="metric-aside">
                  <strong>{{ formatScore(item.averageScore) }} 分</strong>
                  <small>{{ item.completedCount || 0 }} 单 / {{ item.ratingCount || 0 }} 评</small>
                </div>
              </button>
              <div v-if="!sortedTechnicianScores.length" class="empty-block">暂无师傅详情数据</div>
            </div>
          </article>

          <article class="panel-card">
            <template v-if="selectedTechnicianMetric">
              <div class="card-head">
                <div>
                  <h3>{{ selectedTechnicianMetric.name }}</h3>
                  <span>{{ selectedTechnicianMetric.tradeName }} · 当前排序第 {{ technicianMetricRank(selectedTechnicianMetric.id) }} 名</span>
                </div>
              </div>

              <div class="metric-summary-grid">
                <article class="metric-kpi">
                  <span>平均响应时效</span>
                  <strong>{{ selectedTechnicianMetric.avgResponseMinutes || 0 }} 分钟</strong>
                  <small>从派单到接单的平均耗时</small>
                </article>
                <article class="metric-kpi">
                  <span>平均维修时间</span>
                  <strong>{{ selectedTechnicianMetric.avgRepairMinutes || 0 }} 分钟</strong>
                  <small>从进入维修到完工的平均耗时</small>
                </article>
                <article class="metric-kpi">
                  <span>综合评分</span>
                  <strong>{{ formatScore(selectedTechnicianMetric.averageScore) }} 分</strong>
                  <small>按服务态度、质量、时效、沟通综合折算</small>
                </article>
              </div>

              <div class="detail-grid top-gap">
                <div><strong>完成工单</strong><span>{{ selectedTechnicianMetric.completedCount || 0 }} 单</span></div>
                <div><strong>有效评价</strong><span>{{ selectedTechnicianMetric.ratingCount || 0 }} 条</span></div>
                <div><strong>响应样本</strong><span>{{ selectedTechnicianMetric.responseCount || 0 }} 条</span></div>
                <div><strong>当前工种</strong><span>{{ selectedTechnicianMetric.tradeName || "-" }}</span></div>
              </div>

              <div class="info-panel service-note top-gap">
                <strong>详情解读</strong>
                <p>{{ technicianMetricAssessment(selectedTechnicianMetric) }}</p>
              </div>
            </template>
            <div v-else class="empty-block">暂无可展示的师傅详情</div>
          </article>
        </div>
      </section>
      <section v-else-if="activeMenu === 'feedback'" class="stack-page">
        <div class="double-grid">
          <article class="panel-card fixed-box">
            <div class="card-head"><h3>系统播报记录</h3><span>支持编辑、停用和删除历史播报</span></div>
            <div class="notice-list">
              <div v-for="item in state.broadcasts" :key="item.id" class="notice-item broadcast-item">
                <div class="broadcast-head">
                  <strong>{{ item.title }}</strong>
                  <span class="status-pill" :class="item.enabled ? 'status-ok' : 'status-muted'">{{ item.enabled ? "启用中" : "已停用" }}</span>
                </div>
                <p>{{ item.content }}</p>
                <small>{{ item.createdBy || "系统" }} · {{ formatTime(item.updatedAt || item.createdAt) }}</small>
                <div class="detail-actions compact-actions">
                  <button class="ghost-btn compact-btn" @click="editBroadcast(item)">编辑</button>
                  <button class="danger-btn compact-btn" @click="removeBroadcast(item)">删除</button>
                </div>
              </div>
              <div v-if="!state.broadcasts.length" class="empty-block">暂时没有系统播报</div>
            </div>
          </article>
          <article class="panel-card fixed-box">
            <div class="card-head"><h3>{{ broadcastForm.id ? "编辑系统播报" : "新增系统播报" }}</h3><span>保存后两个小程序首页会同步展示最新播报</span></div>
            <div class="form-grid">
              <label>
                <span>播报标题</span>
                <input v-model.trim="broadcastForm.title" type="text" placeholder="例如：全校停水通知" />
              </label>
              <label>
                <span>播报状态</span>
                <select v-model="broadcastForm.enabled">
                  <option :value="true">启用</option>
                  <option :value="false">停用</option>
                </select>
              </label>
              <label class="full-span">
                <span>播报内容</span>
                <textarea v-model.trim="broadcastForm.content" rows="5" placeholder="请输入要同步到两个小程序的播报内容"></textarea>
              </label>
            </div>
            <div class="detail-actions">
              <button class="primary-btn" @click="saveBroadcast">{{ broadcastForm.id ? "保存修改" : "发布播报" }}</button>
              <button class="ghost-btn" @click="resetBroadcastForm">重置</button>
            </div>
          </article>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import * as XLSX from "xlsx";
import {
  adminLogin,
  createAccount,
  createAssignment,
  createMaterial,
  createRegion,
  createTrade,
  del,
  deleteAssignment,
  getBootstrap,
  getOrder,
  hasToken,
  inboundMaterial,
  listAccounts,
  listOrders,
  listPaymentOrders,
  listRefundRequests,
  approveRefundRequest,
  rejectRefundRequest,
  logout,
  post,
  put,
  updateAccount,
  updateAssignment,
  updateMaterial,
  updateRegion,
  updateSettings,
  updateTrade
} from "./api";

const menus = [
  { key: "dashboard", label: "总览驾驶舱", tip: "查看维修热度、负载、库存与评价" },
  { key: "orderManagement", label: "订单管理", tip: "支付订单查询、关联工单与退款处理" },
  { key: "activeOrders", label: "未完成工单", tip: "派单、催办、聊天记录、响应时效" },
  { key: "completedOrders", label: "已完成工单", tip: "历史工单、结单、删除与追溯" },
  { key: "approvals", label: "领料审批", tip: "材料申请审批与出库联动" },
  { key: "materials", label: "库存管理", tip: "库存台账、手工入库、出库记录" },
  { key: "accounts", label: "账号管理", tip: "学生、教师、师傅分开分页管理" },
  { key: "technicianMetrics", label: "师傅详情", tip: "响应时效、维修时间、评分详情" },
  { key: "basic", label: "区域与工种", tip: "区域负责人、工种分类、派单基础数据" },
  { key: "feedback", label: "播报与通知", tip: "系统播报记录与编辑" },
  { key: "orderDetail", label: "工单详情", tip: "工单详情页", hidden: true }
];

const orderMenus = ["activeOrders", "completedOrders"];
const accountTabs = [
  { value: "student", label: "学生账号" },
  { value: "teacher", label: "教师账号" },
  { value: "technician", label: "师傅账号" }
];
const orderStatusOptions = ["待派单", "待接单", "待报价", "待支付", "待线下确认", "维修中", "待评价", "已完成", "已取消"];

const state = reactive({
  trades: [],
  regions: [],
  regionAssignments: [],
  technicians: [],
  materials: [],
  materialCategories: [],
  suppliers: [],
  materialRequests: [],
  stockRecords: [],
  settings: { autoDispatch: true },
  locationCatalog: {},
  notifications: [],
  broadcasts: [],
  dashboard: {
    overview: {},
    hotTrades: [],
    regionHeatmap: [],
    technicianLoads: [],
    lowStock: [],
    recentFeedback: [],
    technicianScores: [],
    monthlyTrend: [],
    statusDistribution: []
  }
});

const auth = reactive({
  viewer: null,
  form: {
    username: "admin",
    password: "admin123"
  }
});

const activeMenu = ref("dashboard");
const booting = ref(true);
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const orderDetail = ref(null);
const orderDetailSourceMenu = ref("activeOrders");
const dispatchSelections = reactive({});
const accountRole = ref("student");
const metricSortKey = ref("score");
const selectedTechnicianMetricId = ref("");

const orderState = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
  totalPages: 1,
  items: [],
  filters: {
    keyword: "",
    reporterKeyword: "",
    technicianId: "",
    regionId: "",
    tradeId: "",
    status: "",
    dateFrom: "",
    dateTo: ""
  }
});

const paymentOrderState = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
  totalPages: 1,
  items: [],
  filters: {
    keyword: "",
    status: "",
    dateFrom: "",
    dateTo: ""
  }
});

const accountState = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
  totalPages: 1,
  keyword: "",
  items: []
});

const settingsForm = reactive({ autoDispatch: true });
const materialForm = reactive({ id: "", name: "", model: "", unit: "个", price: 0, categoryId: "", supplierName: "校园后勤物资中心", minStock: 0, maxStock: 100 });
const inboundForm = reactive({ materialId: "", quantity: 1, price: 0, supplierName: "校园后勤物资中心", remark: "手工入库" });
const outboundForm = reactive({ materialId: "", quantity: 1, reason: "手工出库" });
const materialTabs = [{ key: "add", label: "新增物料" }, { key: "inbound", label: "手工入库" }, { key: "outbound", label: "手工出库" }];
const materialTab = ref("add");
const accountForm = reactive({ id: "", name: "", studentNo: "", phone: "", department: "", appRole: "reporter", userType: "student", tradeId: "", enabled: true, password: "", defaultPasswordHint: "" });
const tradeForm = reactive({ id: "", name: "", description: "" });
const regionForm = reactive({ id: "", name: "", campus: "主校区", sort: 1 });
const assignmentForm = reactive({ id: "", technicianId: "", regionId: "", tradeId: "", note: "" });
const broadcastForm = reactive({ id: "", title: "", content: "", enabled: true });

const loggedIn = computed(() => Boolean(auth.viewer) || hasToken());
const visibleMenus = computed(() => menus.filter((item) => !item.hidden));
const currentMenu = computed(() => menus.find((item) => item.key === activeMenu.value) || menus[0]);
const technicianAccounts = computed(() => state.dashboard.technicianLoads || []);
const pendingMaterialRequests = computed(() => (state.materialRequests || []).filter((item) => item.status === "待审核"));
const currentAccountTab = computed(() => accountTabs.find((item) => item.value === accountRole.value) || accountTabs[0]);
const sortedTechnicianScores = computed(() => {
  const list = [...(state.dashboard.technicianScores || [])];
  if (metricSortKey.value === "response") {
    return list.sort((left, right) => {
      if ((left.avgResponseMinutes || 0) !== (right.avgResponseMinutes || 0)) {
        return (left.avgResponseMinutes || 0) - (right.avgResponseMinutes || 0);
      }
      return (right.averageScore || 0) - (left.averageScore || 0);
    });
  }
  if (metricSortKey.value === "repair") {
    return list.sort((left, right) => {
      if ((left.avgRepairMinutes || 0) !== (right.avgRepairMinutes || 0)) {
        return (left.avgRepairMinutes || 0) - (right.avgRepairMinutes || 0);
      }
      return (right.averageScore || 0) - (left.averageScore || 0);
    });
  }
  return list.sort((left, right) => {
    if ((right.averageScore || 0) !== (left.averageScore || 0)) {
      return (right.averageScore || 0) - (left.averageScore || 0);
    }
    if ((right.completedCount || 0) !== (left.completedCount || 0)) {
      return (right.completedCount || 0) - (left.completedCount || 0);
    }
    return (left.avgResponseMinutes || 0) - (right.avgResponseMinutes || 0);
  });
});
const selectedTechnicianMetric = computed(() => (
  sortedTechnicianScores.value.find((item) => item.id === selectedTechnicianMetricId.value)
  || sortedTechnicianScores.value[0]
  || null
));
function formatTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatMoney(value) {
  return `¥ ${Number(value || 0).toFixed(2)}`;
}

function formatScore(value) {
  return Number(value || 0).toFixed(1);
}

function approvalStatusText(item) {
  if (item.type === "入库") return "已入库";
  if (!item.requestId) return "已出库";
  return item.approvalStatus || "待审核";
}

function approvalStatusClass(item) {
  if (item.type === "入库") return "status-ok";
  if (!item.requestId) return "status-run";
  if (item.approvalStatus === "已通过") return "status-ok";
  if (item.approvalStatus === "已驳回" || item.approvalStatus === "已作废") return "status-danger";
  return "status-warn";
}

function stockStateText(item) {
  if (item.type === "入库") return "已入库";
  if (item.stockState === "consumed") return "已正式出库";
  if (item.stockState === "restored") return "已回补库存";
  return "锁定中";
}

function stockStateClass(item) {
  if (item.type === "入库") return "status-ok";
  if (item.stockState === "consumed") return "status-run";
  if (item.stockState === "restored") return "status-muted";
  return "status-warn";
}

function statusClass(status) {
  return {
    待派单: "status-warn",
    待接单: "status-warn",
    待报价: "status-warn",
    待支付: "status-danger",
    待线下确认: "status-warn",
    维修中: "status-run",
    待评价: "status-info",
    已完成: "status-ok",
    已取消: "status-muted"
  }[status] || "status-muted";
}

function urgencyClass(urgency) {
  return {
    特急: "critical",
    紧急: "urgent",
    一般: "normal"
  }[urgency] || "normal";
}

function orderResponseText(order) {
  const info = order?.responseInfo;
  if (!info || info.minutes === null || info.minutes === undefined) {
    const createdAt = new Date(order?.createdAt || 0).getTime();
    const waitingMinutes = createdAt ? Math.max(0, Math.round((Date.now() - createdAt) / 60000)) : 0;
    return `待接单 / 已等待 ${waitingMinutes} 分钟`;
  }
  return `${info.minutes} 分钟 / ${info.onTime ? "达标" : "超时"}`;
}

function chatMessages(order) {
  return [...(order?.messages || [])].reverse();
}

function chatSenderLabel(item) {
  if (item?.senderRole === "technician") {
    return `师傅 / ${item.senderName}`;
  }
  if (item?.senderRole === "admin") {
    return `后台 / ${item.senderName}`;
  }
  return `师生 / ${item?.senderName || "未知用户"}`;
}

function chatEntryClass(item) {
  if (item?.senderRole === "technician") return "chat-entry-technician";
  if (item?.senderRole === "admin") return "chat-entry-admin";
  return "chat-entry-user";
}

function orderFinishText(order) {
  return formatTime(order?.closedAt || order?.completedAt || order?.updatedAt);
}

function evaluationItems(evaluation) {
  if (!evaluation?.criteria) return [];
  return [
    { label: "服务态度", value: evaluation.criteria.serviceAttitude || 0 },
    { label: "维修质量", value: evaluation.criteria.repairQuality || 0 },
    { label: "到场时效", value: evaluation.criteria.timeliness || 0 },
    { label: "沟通体验", value: evaluation.criteria.communication || 0 }
  ];
}

function technicianChoices(order) {
  return technicianAccounts.value.filter((item) => !order?.tradeId || item.tradeId === order.tradeId || !item.tradeId);
}

function selectTechnicianMetric(id) {
  selectedTechnicianMetricId.value = id;
}

function technicianMetricRank(id) {
  const index = sortedTechnicianScores.value.findIndex((item) => item.id === id);
  return index === -1 ? "-" : index + 1;
}

function technicianMetricAssessment(item) {
  if (!item) return "暂无师傅详情数据。";
  const response = Number(item.avgResponseMinutes || 0);
  const repair = Number(item.avgRepairMinutes || 0);
  const score = Number(item.averageScore || 0);

  if (score >= 4.8 && response <= 30 && repair <= 120) {
    return "综合表现优秀，响应、维修和服务评分都处于较优区间，当前属于表现稳定的师傅。";
  }
  if (score < 4) {
    return "当前综合评分偏低，建议重点关注服务态度、沟通体验和完工质量反馈。";
  }
  if (response > 60) {
    return "当前主要短板在响应时效，建议优先优化接单提醒和到场速度。";
  }
  if (repair > 240) {
    return "当前主要短板在维修耗时，建议重点关注材料准备和现场处理节奏。";
  }
  return "当前整体表现稳定，可以继续结合完成工单数和评价条数持续观察。";
}

function resetMaterialForm() {
  materialForm.id = "";
  materialForm.name = "";
  materialForm.model = "";
  materialForm.unit = "个";
  materialForm.price = 0;
  materialForm.categoryId = state.materialCategories[0]?.id || "";
  materialForm.supplierName = "校园后勤物资中心";
  materialForm.minStock = 0;
  materialForm.maxStock = 100;
}

function editMaterial(item) {
  materialForm.id = item.id;
  materialForm.name = item.name;
  materialForm.model = item.model;
  materialForm.unit = item.unit;
  materialForm.price = Number(item.price || 0);
  materialForm.categoryId = item.categoryId;
  materialForm.supplierName = item.supplierName || "校园后勤物资中心";
  materialForm.minStock = Number(item.minStock || 0);
  materialForm.maxStock = Number(item.maxStock || 100);
}

function resetAccountForm() {
  accountForm.id = "";
  accountForm.name = "";
  accountForm.studentNo = "";
  accountForm.phone = "";
  accountForm.department = "";
  accountForm.appRole = accountRole.value === "technician" ? "technician" : "reporter";
  accountForm.userType = accountRole.value === "teacher" ? "teacher" : "student";
  accountForm.tradeId = "";
  accountForm.enabled = true;
  accountForm.password = "";
  accountForm.defaultPasswordHint = "";
}

function editAccount(item) {
  accountForm.id = item.id;
  accountForm.name = item.name;
  accountForm.studentNo = item.studentNo || "";
  accountForm.phone = item.phone || "";
  accountForm.department = item.department || "";
  accountForm.appRole = item.appRole;
  accountForm.userType = item.userType || "student";
  accountForm.tradeId = item.tradeId || "";
  accountForm.enabled = item.enabled;
  accountForm.password = "";
  accountForm.defaultPasswordHint = item.defaultPasswordHint || "";
}

function resetTradeForm() {
  tradeForm.id = "";
  tradeForm.name = "";
  tradeForm.description = "";
}

function editTrade(item) {
  tradeForm.id = item.id;
  tradeForm.name = item.name;
  tradeForm.description = item.description || "";
}

function resetRegionForm() {
  regionForm.id = "";
  regionForm.name = "";
  regionForm.campus = "主校区";
  regionForm.sort = state.regions.length + 1;
}

function editRegion(item) {
  regionForm.id = item.id;
  regionForm.name = item.name;
  regionForm.campus = item.campus || "主校区";
  regionForm.sort = Number(item.sort || 1);
}

function resetAssignmentForm() {
  assignmentForm.id = "";
  assignmentForm.technicianId = "";
  assignmentForm.regionId = "";
  assignmentForm.tradeId = "";
  assignmentForm.note = "";
}

function editAssignment(item) {
  assignmentForm.id = item.id;
  assignmentForm.technicianId = item.technicianId;
  assignmentForm.regionId = item.regionId;
  assignmentForm.tradeId = item.tradeId || "";
  assignmentForm.note = item.note || "";
}

function resetBroadcastForm() {
  broadcastForm.id = "";
  broadcastForm.title = "";
  broadcastForm.content = "";
  broadcastForm.enabled = true;
}

function editBroadcast(item) {
  broadcastForm.id = item.id;
  broadcastForm.title = item.title || "";
  broadcastForm.content = item.content || "";
  broadcastForm.enabled = item.enabled !== false;
}

function handlePaymentUpload() {}

function syncBootstrap(payload) {
  state.trades = payload.trades || [];
  state.regions = payload.regions || [];
  state.regionAssignments = payload.regionAssignments || [];
  state.technicians = payload.technicians || [];
  state.materials = payload.materials || [];
  state.materialCategories = payload.materialCategories || [];
  state.suppliers = payload.suppliers || [];
  state.materialRequests = payload.materialRequests || [];
  state.stockRecords = payload.stockRecords || [];
  state.settings = payload.settings || state.settings;
  state.locationCatalog = payload.locationCatalog || {};
  state.notifications = payload.notifications || [];
  state.broadcasts = payload.broadcasts || [];
  state.dashboard = payload.dashboard || state.dashboard;
  auth.viewer = payload.viewer || auth.viewer;
  settingsForm.autoDispatch = Boolean(state.settings.autoDispatch);
  inboundForm.materialId ||= state.materials[0]?.id || "";
  inboundForm.supplierName ||= "校园后勤物资中心";
  outboundForm.materialId ||= state.materials[0]?.id || "";
  resetMaterialForm();
  resetRegionForm();
  nextTick(() => renderCharts());
}

const chartInstances = {};

function destroyCharts() {
  Object.values(chartInstances).forEach((inst) => { try { inst.destroy(); } catch (_) { /* ignore */ } });
  Object.keys(chartInstances).forEach((key) => delete chartInstances[key]);
}

const CHART_COLORS = [
  "#2563EB", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6",
  "#EC4899", "#06B6D4", "#F97316", "#14B8A6", "#6366F1",
  "#84CC16", "#D946EF", "#0EA5E9", "#E11D48", "#A855F7"
];

function renderCharts() {
  destroyCharts();
  const dash = state.dashboard;
  if (!dash) return;

  function showEmpty(containerId, canvasId) {
    const container = document.getElementById(canvasId)?.parentElement;
    if (container) {
      container.innerHTML = "<div style='display:flex;align-items:center;justify-content:center;height:100%;color:#9CA3AF;font-size:14px;'>暂无数据</div>";
    }
  }

  const tradeCtx = document.getElementById("chartTradeBar");
  if (tradeCtx && dash.hotTrades && dash.hotTrades.length) {
    const labels = dash.hotTrades.map((item) => item.name);
    const data = dash.hotTrades.map((item) => item.count);
    chartInstances.tradeBar = new Chart(tradeCtx, {
      type: "bar",
      data: {
        labels,
        datasets: [{ label: "报修量", data, backgroundColor: CHART_COLORS.slice(0, labels.length), borderRadius: 6 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
      }
    });
  } else if (tradeCtx) {
    showEmpty(null, "chartTradeBar");
  }

  const monthlyCtx = document.getElementById("chartMonthlyLine");
  if (monthlyCtx && dash.monthlyTrend && dash.monthlyTrend.length) {
    const labels = dash.monthlyTrend.map((item) => item.month);
    const data = dash.monthlyTrend.map((item) => item.count);
    chartInstances.monthlyLine = new Chart(monthlyCtx, {
      type: "line",
      data: {
        labels,
        datasets: [{ label: "报修量", data, borderColor: "#2563EB", backgroundColor: "rgba(37,99,235,0.1)", fill: true, tension: 0.3, pointRadius: 4, pointBackgroundColor: "#2563EB" }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
      }
    });
  } else if (monthlyCtx) {
    showEmpty(null, "chartMonthlyLine");
  }

  const statusCtx = document.getElementById("chartStatusPie");
  if (statusCtx && dash.statusDistribution && dash.statusDistribution.length) {
    const labels = dash.statusDistribution.map((item) => item.status);
    const data = dash.statusDistribution.map((item) => item.count);
    chartInstances.statusPie = new Chart(statusCtx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: CHART_COLORS.slice(0, labels.length),
          borderColor: "#fff",
          borderWidth: 2,
          hoverBorderWidth: 4,
          hoverBorderColor: "#fff",
          hoverOffset: 16,
          spacing: 4
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        cutout: "52%",
        plugins: { legend: { position: "bottom", labels: { boxWidth: 12, padding: 12, font: { size: 11 } } } }
      }
    });
  } else if (statusCtx) {
    showEmpty(null, "chartStatusPie");
  }

  const techCtx = document.getElementById("chartTechPie");
  if (techCtx && dash.technicianLoads) {
    const items = dash.technicianLoads.filter((item) => item.workload > 0);
    if (items.length) {
      const labels = items.map((item) => item.name);
      const data = items.map((item) => item.workload);
      chartInstances.techPie = new Chart(techCtx, {
        type: "doughnut",
        data: {
          labels,
          datasets: [{
            data,
            backgroundColor: CHART_COLORS.slice(0, labels.length),
            borderColor: "#fff",
            borderWidth: 2,
            hoverBorderWidth: 4,
            hoverBorderColor: "#fff",
            hoverOffset: 16,
            spacing: 4
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          cutout: "52%",
          plugins: { legend: { position: "bottom", labels: { boxWidth: 12, padding: 12, font: { size: 11 } } } }
        }
      });
    } else {
      showEmpty(null, "chartTechPie");
    }
  }

  const regionCtx = document.getElementById("chartRegionBar");
  if (regionCtx && dash.regionHeatmap && dash.regionHeatmap.length) {
    const items = dash.regionHeatmap.slice(0, 10);
    const labels = items.map((item) => item.name);
    const data = items.map((item) => item.count);
    chartInstances.regionBar = new Chart(regionCtx, {
      type: "bar",
      data: {
        labels,
        datasets: [{ label: "报修量", data, backgroundColor: CHART_COLORS.slice(0, labels.length), borderRadius: 6 }]
      },
      options: {
        indexAxis: "y",
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } }
      }
    });
  } else if (regionCtx) {
    showEmpty(null, "chartRegionBar");
  }
}

async function refreshBootstrap() {
  loading.value = true;
  error.value = "";
  try {
    syncBootstrap(await getBootstrap());
  } catch (err) {
    error.value = err.message || "后台服务不可用";
    auth.viewer = null;
  } finally {
    loading.value = false;
  }
}

async function loadOrders() {
  if (!orderMenus.includes(activeMenu.value) || !hasToken()) return;
  loading.value = true;
  error.value = "";
  try {
    const response = await listOrders({
      tab: activeMenu.value === "activeOrders" ? "active" : "completed",
      page: orderState.page,
      pageSize: orderState.pageSize,
      ...orderState.filters
    });
    orderState.items = response.items || [];
    orderState.total = response.total || 0;
    orderState.totalPages = response.totalPages || 1;
  } catch (err) {
    error.value = err.message || "工单加载失败";
  } finally {
    loading.value = false;
  }
}

async function loadPaymentOrders() {
  if (activeMenu.value !== "orderManagement" || !hasToken()) return;
  loading.value = true;
  error.value = "";
  try {
    const response = await listPaymentOrders({
      page: paymentOrderState.page,
      pageSize: paymentOrderState.pageSize,
      ...paymentOrderState.filters
    });
    paymentOrderState.items = response.items || [];
    paymentOrderState.total = response.total || 0;
    paymentOrderState.totalPages = response.totalPages || 1;
  } catch (err) {
    error.value = err.message || "支付订单加载失败";
  } finally {
    loading.value = false;
  }
}

function changePaymentOrderPage(page) {
  paymentOrderState.page = page;
  loadPaymentOrders();
}

function paymentStatusClass(state) {
  if (state === "已支付" || state === "免单") return "status-completed";
  if (state === "待支付") return "status-pending";
  if (state === "支付超时") return "status-cancelled";
  return "";
}

function canRefundPayment(item) {
  return item && item.state === "已支付" && item.transactionId && item.refundStatus !== "success" && item.refundStatus !== "processing";
}

async function approveRefund(item) {
  if (!item || !item.outTradeNo) return;
  const confirmed = window.confirm(`确认通过订单 ${item.outTradeNo} 的退款申请吗？将退款 ${formatMoney(item.amount)}。`);
  if (!confirmed) return;
  saving.value = true;
  error.value = "";
  try {
    await approveRefundRequest(item.outTradeNo);
    await loadPaymentOrders();
  } catch (err) {
    error.value = err.message || "退款审核失败";
  } finally {
    saving.value = false;
  }
}

async function rejectRefund(item) {
  if (!item || !item.outTradeNo) return;
  const reason = window.prompt("驳回原因", "不符合退款条件") || "不符合退款条件";
  saving.value = true;
  error.value = "";
  try {
    await rejectRefundRequest(item.outTradeNo, reason);
    await loadPaymentOrders();
  } catch (err) {
    error.value = err.message || "驳回失败";
  } finally {
    saving.value = false;
  }
}

async function openOrder(id) {
  if (!id) {
    orderDetail.value = null;
    return;
  }
  try {
    const response = await getOrder(id);
    orderDetail.value = response.order;
    if (!dispatchSelections[id]) {
      dispatchSelections[id] = technicianChoices(response.order)[0]?.id || "";
    }
  } catch (err) {
    error.value = err.message || "工单详情加载失败";
  }
}

async function openOrderPage(id, sourceMenu = activeMenu.value) {
  orderDetailSourceMenu.value = sourceMenu || "activeOrders";
  await openOrder(id);
  activeMenu.value = "orderDetail";
}

function backToOrderList() {
  activeMenu.value = orderDetailSourceMenu.value || "activeOrders";
}

async function loadAccounts() {
  if (activeMenu.value !== "accounts" || !hasToken()) return;
  loading.value = true;
  error.value = "";
  try {
    const response = await listAccounts({
      role: accountRole.value,
      keyword: accountState.keyword,
      page: accountState.page,
      pageSize: accountState.pageSize
    });
    accountState.items = response.items || [];
    accountState.total = response.total || 0;
    accountState.totalPages = response.totalPages || 1;
  } catch (err) {
    error.value = err.message || "账号列表加载失败";
  } finally {
    loading.value = false;
  }
}

async function runTask(task, options = {}) {
  saving.value = true;
  error.value = "";
  try {
    await task();
    await refreshBootstrap();
    if (options.orders || orderMenus.includes(activeMenu.value)) {
      await loadOrders();
    }
    if ((options.orderDetail || activeMenu.value === "orderDetail") && orderDetail.value?.id) {
      await openOrder(orderDetail.value.id);
    }
    if (options.accounts || activeMenu.value === "accounts") {
      await loadAccounts();
    }
  } catch (err) {
    error.value = err.message || "保存失败";
  } finally {
    saving.value = false;
  }
}

async function submitLogin() {
  loading.value = true;
  error.value = "";
  try {
    const result = await adminLogin(auth.form.username, auth.form.password);
    auth.viewer = result.viewer;
    await refreshBootstrap();
  } catch (err) {
    error.value = err.message || "登录失败";
  } finally {
    loading.value = false;
    booting.value = false;
  }
}

async function handleLogout() {
  await logout();
  auth.viewer = null;
  orderDetail.value = null;
  orderDetailSourceMenu.value = "activeOrders";
}

async function submitDispatch(order) {
  const technicianId = dispatchSelections[order.id];
  if (!technicianId) {
    error.value = "请先选择师傅";
    return;
  }
  await runTask(() => post(`/work-orders/${order.id}/dispatch`, { technicianId }), { orders: true, orderDetail: true });
}

function canConfirmOfflinePayment(order) {
  return order?.status === "待线下确认";
}

function canWaivePayment(order) {
  return !["已完成", "已取消"].includes(order?.status) && ["待报价", "待支付", "待线下确认"].includes(order?.status);
}

function canCloseOrder(order) {
  return ["待评价", "已取消"].includes(order?.status);
}

async function confirmOfflinePayment(order) {
  await runTask(() => post(`/work-orders/${order.id}/payment`, { action: "confirm-offline", note: "后台已确认线下支付到账" }), { orders: true, orderDetail: true });
}

async function waivePayment(order) {
  await runTask(() => post(`/work-orders/${order.id}/payment`, { action: "waive", note: "后台设置为 0 元处理" }), { orders: true, orderDetail: true });
}

async function closeOrder(order) {
  await runTask(() => post(`/work-orders/${order.id}/close`, { note: "后台直接归档工单" }), { orders: true, orderDetail: true });
}

async function deleteOrder(order) {
  if (!window.confirm(`确认删除工单 ${order.orderNo} 吗？`)) return;
  await runTask(() => del(`/work-orders/${order.id}`), { orders: true });
  if (orderDetail.value?.id === order.id) {
    orderDetail.value = null;
    backToOrderList();
  }
}

async function approveRequest(item) {
  const remark = window.prompt("审批备注", "库存充足，准予出库") || "库存充足，准予出库";
  await runTask(() => post(`/material-requests/${item.id}/decision`, { action: "approve", remark }));
}

async function rejectRequest(item) {
  const remark = window.prompt("驳回原因", "当前库存不足，请修改后重新提交") || "当前库存不足，请修改后重新提交";
  await runTask(() => post(`/material-requests/${item.id}/decision`, { action: "reject", remark }));
}

async function saveMaterial() {
  const body = { ...materialForm };
  await runTask(() => materialForm.id ? updateMaterial(materialForm.id, body) : createMaterial(body));
}

async function submitInbound() {
  await runTask(() => inboundMaterial({ ...inboundForm }));
}

async function submitOutbound() {
  await runTask(() => post("/materials/outbound", { ...outboundForm }));
}
async function saveAccount() {
  accountForm.appRole = accountRole.value === "technician" ? "technician" : "reporter";
  if (accountForm.appRole === "reporter") {
    accountForm.userType = accountRole.value === "teacher" ? "teacher" : "student";
  }
  const body = { ...accountForm };
  await runTask(() => accountForm.id ? updateAccount(accountForm.id, body) : createAccount(body), { accounts: true });
  resetAccountForm();
}

function downloadAccountTemplate() {
  const role = accountRole.value;
  let headers, exampleRow;
  if (role === "technician") {
    headers = ["姓名", "手机号", "工种ID", "部门/备注", "公众号OpenID", "登录密码", "启用状态"];
    exampleRow = ["张师傅", "13800138000", "", "后勤部", "", "", "是"];
  } else if (role === "teacher") {
    headers = ["姓名", "工号", "手机号", "账号类型", "部门/备注", "登录密码", "启用状态"];
    exampleRow = ["王老师", "2021001", "13900139000", "教师", "计算机系", "", "是"];
  } else {
    headers = ["姓名", "学号", "手机号", "账号类型", "部门/备注", "登录密码", "启用状态"];
    exampleRow = ["李同学", "20210001", "13700137000", "学生", "计算机系", "", "是"];
  }
  const ws = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
  ws["!cols"] = headers.map(() => ({ wch: 18 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "账号导入模板");
  XLSX.writeFile(wb, `账号导入模板_${currentAccountTab.value.label}.xlsx`);
}

async function handleAccountImport(event) {
  const file = event.target.files[0];
  if (!file) return;
  loading.value = true;
  error.value = "";
  try {
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    if (rows.length < 2) {
      error.value = "Excel 文件中没有数据行";
      return;
    }
    const headers = rows[0].map((h) => String(h || "").trim());
    const role = accountRole.value;
    let successCount = 0;
    let failCount = 0;
    const errors = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.every((cell) => !cell)) continue;
      try {
        const accountData = buildAccountFromRow(headers, row, role);
        await createAccount(accountData);
        successCount++;
      } catch (err) {
        failCount++;
        errors.push(`第 ${i + 1} 行: ${err.message}`);
      }
    }

    await loadAccounts();
    if (failCount > 0) {
      error.value = `导入完成：成功 ${successCount} 条，失败 ${failCount} 条。${errors.slice(0, 3).join("；")}${errors.length > 3 ? "..." : ""}`;
    } else {
      error.value = "";
      window.alert(`成功导入 ${successCount} 条账号`);
    }
  } catch (err) {
    error.value = "Excel 文件解析失败：" + (err.message || "未知错误");
  } finally {
    loading.value = false;
    event.target.value = "";
  }
}

function buildAccountFromRow(headers, row, role) {
  const getVal = (name) => {
    const idx = headers.findIndex((h) => h === name);
    return idx >= 0 ? String(row[idx] || "").trim() : "";
  };
  const account = {
    name: getVal("姓名"),
    appRole: role === "technician" ? "technician" : "reporter",
    enabled: getVal("启用状态") !== "否"
  };
  if (role === "technician") {
    account.phone = getVal("手机号");
    account.tradeId = getVal("工种ID");
    account.department = getVal("部门/备注");
  } else {
    account.studentNo = getVal("工号") || getVal("学号");
    account.phone = getVal("手机号");
    account.userType = getVal("账号类型") === "教师" ? "teacher" : "student";
    account.department = getVal("部门/备注");
  }
  const pwd = getVal("登录密码");
  if (pwd) account.password = pwd;
  return account;
}

async function saveTrade() {
  const body = { ...tradeForm };
  await runTask(() => tradeForm.id ? updateTrade(tradeForm.id, body) : createTrade(body));
  resetTradeForm();
}

async function saveRegion() {
  const body = { ...regionForm };
  await runTask(() => regionForm.id ? updateRegion(regionForm.id, body) : createRegion(body));
  resetRegionForm();
}

async function saveAssignment() {
  const body = { ...assignmentForm };
  await runTask(() => assignmentForm.id ? updateAssignment(assignmentForm.id, body) : createAssignment(body));
  resetAssignmentForm();
}

async function removeAssignment(item) {
  if (!window.confirm(`确认删除 ${item.regionName} / ${item.technicianName} 的负责人关系吗？`)) return;
  await runTask(() => deleteAssignment(item.id));
}

async function saveBroadcast() {
  const body = { ...broadcastForm };
  await runTask(() => broadcastForm.id ? put(`/broadcasts/${broadcastForm.id}`, body) : post('/broadcasts', body));
  resetBroadcastForm();
}

async function removeBroadcast(item) {
  if (!window.confirm(`确认删除播报“${item.title}”吗？`)) return;
  await runTask(() => del(`/broadcasts/${item.id}`));
  if (broadcastForm.id === item.id) {
    resetBroadcastForm();
  }
}

async function saveSettings() {
  await runTask(() => updateSettings({ autoDispatch: settingsForm.autoDispatch }));
}

async function saveDispatchMode(enabled) {
  if (Boolean(state.settings.autoDispatch) === Boolean(enabled) && Boolean(settingsForm.autoDispatch) === Boolean(enabled)) {
    return;
  }
  settingsForm.autoDispatch = Boolean(enabled);
  await saveSettings();
}

function switchMenu(key) {
  activeMenu.value = key;
}

function switchAccountRole(role) {
  accountRole.value = role;
  accountState.page = 1;
  resetAccountForm();
  loadAccounts();
}

function changeOrderPage(page) {
  orderState.page = page;
  loadOrders();
}

function changeAccountPage(page) {
  accountState.page = page;
  loadAccounts();
}

async function refreshAll() {
  await refreshBootstrap();
  await loadOrders();
  await loadAccounts();
  if (activeMenu.value === "orderDetail" && orderDetail.value?.id) {
    await openOrder(orderDetail.value.id);
  }
}

watch(activeMenu, async () => {
  if (activeMenu.value === "dashboard") {
    await refreshBootstrap();
  }
  if (orderMenus.includes(activeMenu.value)) {
    orderState.page = 1;
    await loadOrders();
  }
  if (activeMenu.value === "orderManagement") {
    paymentOrderState.page = 1;
    await loadPaymentOrders();
  }
  if (activeMenu.value === "accounts") {
    accountState.page = 1;
    await loadAccounts();
  }
});

watch(sortedTechnicianScores, (items) => {
  if (!items.length) {
    selectedTechnicianMetricId.value = "";
    return;
  }
  if (!items.some((item) => item.id === selectedTechnicianMetricId.value)) {
    selectedTechnicianMetricId.value = items[0].id;
  }
}, { immediate: true });

onMounted(async () => {
  resetAccountForm();
  resetTradeForm();
  resetAssignmentForm();
  resetBroadcastForm();
  if (!hasToken()) {
    booting.value = false;
    return;
  }
  await refreshBootstrap();
  booting.value = false;
});
</script>

<style scoped>
/* ===== 登录页 ===== */
.login-shell {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
  background:
    radial-gradient(ellipse 80% 60% at 20% 30%, rgba(79, 110, 247, 0.06) 0%, transparent 55%),
    radial-gradient(ellipse 60% 50% at 80% 70%, rgba(16, 185, 129, 0.05) 0%, transparent 55%),
    radial-gradient(ellipse 50% 40% at 50% 10%, rgba(99, 102, 241, 0.04) 0%, transparent 55%),
    linear-gradient(180deg, #F8F9FC 0%, #F0F2F8 100%);
}

.login-card {
  width: min(440px, 100%);
  background: var(--color-surface);
  border-radius: var(--radius-2xl);
  padding: 48px 40px 36px;
  box-shadow: var(--shadow-xl);
  border: 1px solid var(--color-border-light);
}

.login-brand {
  text-align: center;
  margin-bottom: 36px;
}

.login-brand .brand-mark {
  margin: 0 auto 20px;
  width: 80px;
  height: 80px;
  border-radius: var(--radius-xl);
  font-size: 22px;
  box-shadow: 0 8px 24px rgba(79, 110, 247, 0.25);
}

.login-brand h1 {
  font-size: 26px;
  font-weight: 800;
  color: var(--color-text);
  margin: 0 0 8px;
  letter-spacing: -0.01em;
}

.login-brand p {
  font-size: 14px;
  color: var(--color-text-secondary);
  margin: 0;
  line-height: 1.6;
}

.login-form {
  display: grid;
  gap: 14px;
}

.input-group {
  position: relative;
  display: flex;
  align-items: center;
}

.input-icon {
  position: absolute;
  left: 16px;
  font-size: 18px;
  z-index: 1;
  pointer-events: none;
  opacity: 0.4;
}

.input-group input {
  width: 100%;
  padding: 14px 16px 14px 44px;
  border: 1.5px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-bg-alt);
  font-size: 15px;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast), background var(--transition-fast);
}

.input-group input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px var(--color-primary-light);
  background: var(--color-surface);
}

.login-btn {
  width: 100%;
  padding: 14px 24px;
  border: none;
  border-radius: var(--radius-lg);
  background: linear-gradient(135deg, var(--color-primary), var(--color-primary-hover));
  color: var(--color-text-inverse);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: transform var(--transition-fast), box-shadow var(--transition-fast), opacity var(--transition-fast);
  box-shadow: 0 4px 16px var(--color-primary-glow);
}

.login-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 8px 24px rgba(79, 110, 247, 0.28);
}

.login-btn:active:not(:disabled) {
  transform: translateY(0);
}

.login-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* ===== 品牌标识 ===== */
.brand-mark {
  width: 68px;
  height: 68px;
  display: grid;
  place-items: center;
  border-radius: var(--radius-xl);
  background: linear-gradient(135deg, var(--color-primary), #6366F1);
  color: #fff;
  font-weight: 800;
  font-size: 17px;
  letter-spacing: 0.1em;
}

.brand-mark.small {
  width: 48px;
  height: 48px;
  margin-bottom: 0;
  font-size: 12px;
}

/* ===== 主布局 ===== */
.app-shell {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  min-height: 100vh;
  background: var(--color-bg);
}

/* ===== 侧边栏 ===== */
.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  padding: 20px 12px;
  background: linear-gradient(180deg, #1E293B 0%, #0F172A 100%);
  color: #CBD5E1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.sidebar-head {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px;
  border-radius: var(--radius-lg);
  background: rgba(255, 255, 255, 0.04);
}

.sidebar-head h2 {
  font-size: 22px;
  line-height: 1.2;
  white-space: nowrap;
  font-weight: 800;
  color: #F1F5F9;
  margin: 0;
}

.menu-list {
  display: grid;
  gap: 4px;
  overflow-y: auto;
  padding-right: 2px;
  flex: 1;
  min-height: 0;
}

.menu-list::-webkit-scrollbar { width: 0; height: 0; }

.menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  border: 0;
  color: #94A3B8;
  background: transparent;
  border-radius: var(--radius-md);
  padding: 12px 14px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  transition: all var(--transition-fast);
  text-align: left;
}

.menu-item::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.35;
  flex-shrink: 0;
}

.menu-item:hover {
  background: rgba(255, 255, 255, 0.05);
  color: #E2E8F0;
}

.menu-item.active {
  background: var(--color-primary);
  color: #FFFFFF;
  box-shadow: 0 4px 12px rgba(79, 110, 247, 0.35);
}

.menu-item.active::before {
  opacity: 1;
  background: #FFFFFF;
}

.sidebar-footer {
  margin-top: auto;
  padding: 14px;
  border-radius: var(--radius-lg);
  background: rgba(255, 255, 255, 0.04);
  display: grid;
  gap: 10px;
}

.sidebar-footer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sidebar-footer-head strong {
  color: #F1F5F9;
  font-size: 12px;
}

.sidebar-footer-head span {
  color: #94A3B8;
  font-size: 11px;
  white-space: nowrap;
}

.dispatch-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.dispatch-chip {
  border: 0;
  border-radius: var(--radius-full);
  padding: 8px 10px;
  background: rgba(255, 255, 255, 0.06);
  color: #94A3B8;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  transition: all var(--transition-fast);
}

.dispatch-chip:hover {
  background: rgba(255, 255, 255, 0.1);
}

.dispatch-chip.active {
  background: var(--color-primary);
  color: #FFFFFF;
  box-shadow: 0 2px 8px rgba(79, 110, 247, 0.35);
}

/* ===== 内容区 ===== */
.content-shell {
  min-height: 100vh;
  padding: 28px 32px 40px;
  overflow-y: auto;
}

/* ===== 顶栏 ===== */
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 24px;
}

.topbar h1 {
  font-size: 26px;
  font-weight: 800;
  color: var(--color-text);
  letter-spacing: -0.01em;
  margin: 0;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* ===== 通用布局 ===== */
.stack-page { display: grid; gap: 16px; }

.summary-grid { display: grid; gap: 16px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.double-grid { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.triple-grid { display: grid; gap: 16px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.detail-grid { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.filter-grid { display: grid; gap: 16px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.form-grid { display: grid; gap: 16px; }
.form-grid.two-column { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.narrow-gap { gap: 12px; }

/* ===== 卡片 ===== */
.panel-card {
  background: var(--color-surface);
  border-radius: var(--radius-xl);
  padding: 24px;
  box-shadow: var(--shadow-sm);
  border: 1px solid var(--color-border-light);
}

.summary-card {
  background: var(--color-surface);
  border-radius: var(--radius-xl);
  padding: 22px 24px;
  box-shadow: var(--shadow-sm);
  border: 1px solid var(--color-border-light);
  display: grid;
  gap: 6px;
}

.summary-card span {
  color: var(--color-text-secondary);
  font-weight: 600;
  font-size: 13px;
}

.summary-card strong {
  font-size: 36px;
  font-weight: 800;
  color: var(--color-text);
  line-height: 1.1;
}

.summary-card small {
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.hero-card {
  background: linear-gradient(135deg, rgba(79, 110, 247, 0.05), rgba(99, 102, 241, 0.03));
  border-color: rgba(79, 110, 247, 0.1);
}

.fixed-box {
  height: 480px;
  display: flex;
  flex-direction: column;
}

.fixed-box .ranking-list,
.fixed-box .notice-list,
.fixed-box .tag-wrap,
.fixed-box .form-grid {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: none;
  align-content: flex-start;
}

.fixed-box .ranking-list::-webkit-scrollbar,
.fixed-box .notice-list::-webkit-scrollbar,
.fixed-box .tag-wrap::-webkit-scrollbar,
.fixed-box .form-grid::-webkit-scrollbar { width: 0; height: 0; }

/* ===== 卡片头部 ===== */
.card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.card-head.between {
  justify-content: space-between;
}

.card-head h3 {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text);
  margin: 0;
}

.card-head span {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.compact-head { align-items: flex-start; }

.chart-card { min-height: 320px; display: flex; flex-direction: column; }
.chart-body { flex: 1; position: relative; min-height: 240px; }
.chart-body canvas { width: 100% !important; height: 100% !important; }
.charts-section { margin-top: 8px; }
.charts-section .double-grid { margin-bottom: 16px; }

/* ===== 排名列表 =====  */
.ranking-list { display: grid; gap: 8px; }

.ranking-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
  white-space: nowrap;
}

.ranking-row.two-line { align-items: flex-start; }

.ranking-row strong { font-size: 13px; color: var(--color-text); }
.ranking-row span { font-size: 13px; color: var(--color-text-secondary); font-weight: 600; }
.ranking-row small { font-size: 11px; color: var(--color-text-muted); display: block; margin-top: 2px; }

/* ===== 通知列表 ===== */
.notice-list { display: grid; gap: 10px; }
.notice-list.slim { max-height: 400px; overflow: auto; }

.notice-item {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
}

.notice-item strong { font-size: 13px; color: var(--color-text); }
.notice-item p { margin: 4px 0; line-height: 1.6; font-size: 13px; color: var(--color-text-secondary); }
.notice-item small { font-size: 11px; color: var(--color-text-muted); }

/* ===== 标签 ===== */
.tag-wrap { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }

.tag-chip {
  background: var(--color-primary-light);
  color: var(--color-primary);
  padding: 6px 12px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

/* ===== 表格 ===== */
.table-wrap { overflow: auto; border-radius: var(--radius-md); }
.table-wrap.small { max-height: 520px; }

.data-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

.data-table th,
.data-table td {
  padding: 11px 14px;
  border-bottom: 1px solid var(--color-border-light);
  text-align: left;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.data-table th {
  color: var(--color-text-secondary);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  background: var(--color-bg-alt);
}

.data-table tbody tr:hover { background: var(--color-bg-alt); }
.data-table tr.selected { background: var(--color-primary-light); }
.compact th, .compact td { font-size: 12px; }

/* ===== 状态标签 ===== */
.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border-radius: var(--radius-full);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.01em;
  white-space: nowrap;
}

.status-warn { background: var(--color-warning-light); color: #B45309; }
.status-info { background: var(--color-info-light); color: #4338CA; }
.status-run { background: var(--color-primary-light); color: var(--color-primary-hover); }
.status-ok { background: var(--color-success-light); color: #047857; }
.status-danger { background: var(--color-danger-light); color: var(--color-danger); }
.status-muted { background: rgba(100, 116, 139, 0.08); color: var(--color-text-secondary); }

.urgency-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.urgency-critical { background: var(--color-danger-light); color: var(--color-danger); }
.urgency-urgent { background: var(--color-warning-light); color: #D97706; }
.urgency-normal { background: rgba(100, 116, 139, 0.08); color: var(--color-text-secondary); }

.transfer-origin {
  color: #E65100;
  font-weight: 600;
  background: #FFF3E0;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
}

/* ===== 按钮 ===== */
.primary-btn, .ghost-btn, .danger-btn, .tab-btn, .text-btn {
  border: 0;
  cursor: pointer;
  font-weight: 600;
  transition: all var(--transition-fast);
  white-space: nowrap;
}

.primary-btn, .ghost-btn, .danger-btn, .tab-btn {
  border-radius: var(--radius-full);
  padding: 9px 18px;
  font-size: 13px;
}

.primary-btn {
  background: linear-gradient(135deg, var(--color-primary), var(--color-primary-hover));
  color: var(--color-text-inverse);
  box-shadow: 0 2px 8px var(--color-primary-glow);
}

.primary-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(79, 110, 247, 0.28);
}

.ghost-btn {
  background: var(--color-bg-alt);
  color: var(--color-text);
  border: 1px solid var(--color-border);
}

.ghost-btn:hover {
  background: var(--color-border-light);
  border-color: var(--color-text-muted);
}

.danger-btn {
  background: var(--color-danger-light);
  color: var(--color-danger);
}

.danger-btn:hover { background: rgba(239, 68, 68, 0.16); }

.tab-btn {
  background: transparent;
  color: var(--color-text-secondary);
}

.tab-btn:hover { color: var(--color-text); }

.tab-btn.active {
  background: var(--color-primary-light);
  color: var(--color-primary);
  font-weight: 700;
}

.text-btn {
  background: transparent;
  color: var(--color-primary);
  padding: 0;
  font-size: 13px;
}

.text-btn:hover { color: var(--color-primary-hover); text-decoration: underline; }
.danger-text { color: var(--color-danger); }

.compact-btn { padding: 7px 12px; font-size: 12px; }

/* ===== 表单 ===== */
input, select, textarea {
  width: 100%;
  border: 1px solid var(--color-border);
  background: var(--color-bg-alt);
  border-radius: var(--radius-md);
  padding: 11px 14px;
  min-width: 0;
  font-size: 14px;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px var(--color-primary-light);
  background: var(--color-surface);
}

textarea { resize: vertical; }

.filter-grid label,
.form-grid label {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

label span {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.full-span { grid-column: 1 / -1; }

/* ===== 工具栏 ===== */
.toolbar-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.toolbar-row input { flex: 1; }

/* ===== 分页 ===== */
.pager-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
}

.pager-row span { font-size: 13px; color: var(--color-text-secondary); white-space: nowrap; }

/* ===== 操作区 ===== */
.detail-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.inline-form {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.inline-form select { flex: 1; }

/* ===== 工单详情 ===== */
.detail-page { display: grid; gap: 18px; }

.detail-page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.detail-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.detail-grid-wide { grid-template-columns: repeat(3, minmax(0, 1fr)); }

.detail-grid > div {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.detail-grid strong { font-size: 12px; color: var(--color-text-secondary); white-space: nowrap; }
.detail-grid span { font-size: 13px; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.detail-block { display: grid; gap: 10px; }
.detail-block strong { font-size: 14px; color: var(--color-text); }
.detail-block p { margin: 0; line-height: 1.7; font-size: 13px; color: var(--color-text-secondary); }

.action-card {
  padding: 16px;
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
}

.service-note {
  padding: 14px;
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
}

.service-note p { font-size: 13px; color: var(--color-text-secondary); margin: 3px 0; }

/* ===== 聊天记录 ===== */
.chat-log { display: grid; gap: 8px; }

.chat-entry {
  border-radius: var(--radius-md);
  padding: 12px 14px;
}

.chat-entry-user { background: var(--color-primary-light); }
.chat-entry-technician { background: var(--color-success-light); }
.chat-entry-admin { background: rgba(100, 116, 139, 0.08); }

.chat-entry-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.chat-entry-head strong { font-size: 13px; }
.chat-entry-head small { color: var(--color-text-secondary); white-space: nowrap; font-size: 11px; }
.chat-entry p { margin: 6px 0 0; line-height: 1.6; font-size: 13px; }

/* ===== 图片 ===== */
.image-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }

.image-grid img {
  width: 80px;
  height: 80px;
  object-fit: cover;
  border-radius: var(--radius-md);
  background: var(--color-border-light);
}

.image-grid-compact img { width: 64px; height: 64px; }
.image-section-two { grid-template-columns: repeat(2, minmax(0, 1fr)); }

/* ===== 师傅详情 ===== */
.metric-layout { align-items: start; }
.metric-layout .panel-card { height: 520px; display: flex; flex-direction: column; }
.metric-layout .panel-card .card-head { flex-shrink: 0; }
.metric-layout .panel-card .metric-list { flex: 1; overflow-y: auto; }

.metric-list { display: grid; gap: 6px; }

.metric-list-item {
  width: 100%;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  padding: 12px 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.metric-list-item:hover { border-color: var(--color-primary); box-shadow: var(--shadow-sm); }

.metric-list-item.active {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px var(--color-primary-light);
  background: linear-gradient(180deg, rgba(79, 110, 247, 0.03), var(--color-surface));
}

.metric-rank {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-sm);
  background: var(--color-primary-light);
  color: var(--color-primary);
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 12px;
  flex-shrink: 0;
}

.metric-main { flex: 1; text-align: left; display: grid; gap: 2px; min-width: 0; }
.metric-main strong { font-size: 13px; }
.metric-main small { color: var(--color-text-secondary); font-size: 11px; white-space: nowrap; }

.metric-aside { text-align: right; display: grid; gap: 2px; }
.metric-aside strong { font-size: 14px; color: var(--color-primary); }
.metric-aside small { color: var(--color-text-secondary); font-size: 11px; white-space: nowrap; }

.metric-summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }

.metric-kpi {
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
  padding: 14px;
  display: grid;
  gap: 4px;
}

.metric-kpi span { color: var(--color-text-secondary); font-size: 11px; }
.metric-kpi strong { font-size: 22px; line-height: 1.15; color: var(--color-text); font-weight: 800; }
.metric-kpi small { color: var(--color-text-muted); font-size: 11px; }

/* ===== 简单列表 ===== */
.simple-list { max-height: 300px; overflow: auto; display: grid; gap: 6px; }
.simple-list + .form-grid { margin-top: 16px; }
.simple-list::-webkit-scrollbar { width: 0; height: 0; }

.list-button {
  width: 100%;
  text-align: left;
  border: 0;
  display: grid;
  gap: 3px;
  cursor: pointer;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
  transition: background var(--transition-fast);
}

.list-button:hover { background: var(--color-border-light); }
.list-button.flat { background: transparent; padding: 0; }
.list-button small { color: var(--color-text-secondary); font-size: 12px; }

.assignment-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
}

/* ===== 审批 ===== */
.approval-list { display: grid; gap: 12px; }

.approval-card {
  padding: 16px;
  border-radius: var(--radius-md);
  background: var(--color-bg-alt);
  display: grid;
  gap: 10px;
}

.approval-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.line-list { display: grid; gap: 4px; }

.line-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}

/* ===== 其他 ===== */
.empty-block {
  color: var(--color-text-muted);
  text-align: center;
  padding: 24px;
  font-size: 13px;
}

.error-banner {
  padding: 10px 14px;
  margin: 12px 0;
  border-radius: var(--radius-md);
  background: var(--color-danger-light);
  color: var(--color-danger);
  font-size: 13px;
  font-weight: 600;
}

.order-link { font-weight: 700; white-space: nowrap; }

.mono-text {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-text-secondary);
}

.subtle-text { color: var(--color-text-muted); font-size: 12px; }

.import-btn-label { display: inline-flex; }

h4 {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text);
  margin-bottom: 6px;
}

.top-gap { margin-top: 14px; }
.sub-panel.top-gap { margin-top: 16px; }

.refund-success { background: var(--color-success-light); color: #047857; }
.refund-processing { background: var(--color-warning-light); color: #B45309; }
.refund-failed { background: var(--color-danger-light); color: var(--color-danger); }

.compact-list { max-height: 240px; }
.broadcast-item { position: relative; }

.compact-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}

.broadcast-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.inline-select {
  display: grid;
  gap: 3px;
  min-width: 200px;
}

.inline-select span { color: var(--color-text-secondary); font-size: 11px; white-space: nowrap; }

.score-list { margin-top: 14px; }

.tab-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ===== 响应式 ===== */
@media (max-width: 1440px) {
  .summary-grid, .filter-grid, .detail-grid, .metric-summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .double-grid, .triple-grid { grid-template-columns: 1fr; }
}

@media (max-width: 960px) {
  .metric-summary-grid { grid-template-columns: 1fr; }
  .metric-list-item { align-items: flex-start; }
  .metric-aside { text-align: left; }
  .inline-select { min-width: 100%; }
}
</style>





