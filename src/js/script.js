document.addEventListener('DOMContentLoaded', function() {
    // 1. URL raiz correta (sem o /rest/v1/)
    const SUPABASE_URL = 'https://fgeaimjusnvufagntosz.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_edednzTH-4ojmbPLpjuI5w_8Z_C-f6I';
    const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

    const calendarEl = document.getElementById('calendario');
    const barraPagamento = document.getElementById('barra-pagamento');
    const textoReserva = document.getElementById('texto-reserva');

    const VALOR_POR_HORA = 100;
    const btnConfirmar = document.getElementById('btn-confirmar');
    const modalPagamento = document.getElementById('modal-pagamento');
    const fecharModal = document.getElementById('fechar-modal');
    const modalHorario = document.getElementById('modal-horario');
    const modalValor = document.getElementById('modal-valor');
    const btnCopiarPix = document.getElementById('btn-copiar-pix');
    const btnSimularPix = document.getElementById('btn-simular-pix');
    const formCartao = document.getElementById('form-cartao');

    

    let reservaAtual = null;
    const isMobile = window.innerWidth < 768;

    let usuarioLogado = null;
    let aguardandoLoginParaPagar = false;

    const modalAuth = document.getElementById('modal-auth');
    const fecharModalAuth = document.getElementById('fechar-modal-auth');
    const linkAbrirLogin = document.getElementById('link-abrir-login');
    const linkAbrirCadastro = document.getElementById('link-abrir-cadastro');
    const infoUsuarioLogado = document.getElementById('info-usuario-logado');
    const nomeUsuarioTopo = document.getElementById('nome-usuario-topo');
    const btnSair = document.getElementById('btn-sair');
    const formLogin = document.getElementById('form-login');
    const formCadastro = document.getElementById('form-cadastro');

    function atualizarInterfaceUsuario(user) {
        usuarioLogado = user;
        if (user) {
            const nome = user.user_metadata?.nome || user.email.split('@')[0];
            if (nomeUsuarioTopo) nomeUsuarioTopo.textContent = nome;
            if (linkAbrirLogin) linkAbrirLogin.classList.add('oculto');
            if (linkAbrirCadastro) linkAbrirCadastro.classList.add('oculto');
            if (infoUsuarioLogado) infoUsuarioLogado.classList.remove('oculto');
        } else {
            if (linkAbrirLogin) linkAbrirLogin.classList.remove('oculto');
            if (linkAbrirCadastro) linkAbrirCadastro.classList.remove('oculto');
            if (infoUsuarioLogado) infoUsuarioLogado.classList.add('oculto');
        }
    }

    supabaseClient.auth.getSession().then(({ data: { session } }) => {
        atualizarInterfaceUsuario(session?.user || null);
    });

    supabaseClient.auth.onAuthStateChange((_event, session) => {
        atualizarInterfaceUsuario(session?.user || null);
    });

    function abrirModalAuth(aba) {
        if (!modalAuth) return;
        modalAuth.classList.remove('oculto');
        document.querySelectorAll('.aba-auth').forEach(b => {
            b.classList.toggle('ativa', b.dataset.form === aba);
        });
        if (formLogin) formLogin.classList.toggle('oculto', aba !== 'login');
        if (formCadastro) formCadastro.classList.toggle('oculto', aba !== 'cadastro');
    }

    if (linkAbrirLogin) {
        linkAbrirLogin.addEventListener('click', (e) => {
            e.preventDefault();
            abrirModalAuth('login');
        });
    }

    if (linkAbrirCadastro) {
        linkAbrirCadastro.addEventListener('click', (e) => {
            e.preventDefault();
            abrirModalAuth('cadastro');
        });
    }

    if (fecharModalAuth) {
        fecharModalAuth.addEventListener('click', () => {
            modalAuth.classList.add('oculto');
            aguardandoLoginParaPagar = false;
        });
    }

    document.querySelectorAll('.aba-auth').forEach(aba => {
        aba.addEventListener('click', () => abrirModalAuth(aba.dataset.form));
    });

    if (formCadastro) {
        formCadastro.addEventListener('submit', async (e) => {
            e.preventDefault();
            const nome = document.getElementById('cad-nome').value;
            const telefone = document.getElementById('cad-telefone').value;
            const email = document.getElementById('cad-email').value;
            const password = document.getElementById('cad-senha').value;

            const { error } = await supabaseClient.auth.signUp({
                email,
                password,
                options: { data: { nome, telefone } }
            });

            if (error) {
                alert('Erro ao cadastrar: ' + error.message);
                return;
            }

            modalAuth.classList.add('oculto');
            formCadastro.reset();
            alert('Conta criada com sucesso!');

            if (aguardandoLoginParaPagar && reservaAtual) {
                aguardandoLoginParaPagar = false;
                btnConfirmar.click();
            }
        });
    }

    if (formLogin) {
        formLogin.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-senha').value;

            const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

            if (error) {
                alert('E-mail ou senha incorretos.');
                return;
            }

            modalAuth.classList.add('oculto');
            formLogin.reset();

            if (aguardandoLoginParaPagar && reservaAtual) {
                aguardandoLoginParaPagar = false;
                btnConfirmar.click();
            }
        });
    }

    if (btnSair) {
        btnSair.addEventListener('click', async (e) => {
            e.preventDefault();
            await supabaseClient.auth.signOut();
            alert('Você saiu da sua conta.');
        });
    }

    const calendar = new FullCalendar.Calendar(calendarEl, {
        initialView: isMobile ? 'timeGridDay' : 'timeGridWeek',
        locale: 'pt-br',
        slotMinTime: '08:00:00',
        slotMaxTime: '23:00:00',
        slotDuration: '00:30:00',
        allDaySlot: false,
        selectable: true,
        selectMirror: true,
        selectOverlap: false,
        nowIndicator: true,
        selectLongPressDelay: 150,

        // 2. Protege tanto a barra inferior quanto o modal de desmarcarem o horário
        unselectCancel: '#barra-pagamento, #modal-pagamento',

        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: isMobile ? '' : 'timeGridWeek,timeGridDay'
        },

        buttonText: {
            today: 'Hoje',
            week: 'Semana',
            day: 'Dia'
        },

        selectAllow: function(selectInfo) {
            return selectInfo.start >= new Date();
        },

        // 3. Busca os horários ocupados direto do Supabase
                events: async function(info, successCallback, failureCallback) {
            const [resAvulsas, resMensalistas] = await Promise.all([
                supabaseClient.from('reservas').select('*').neq('status', 'cancelado'),
                supabaseClient.from('mensalistas').select('*')
            ]);

            if (resAvulsas.error || resMensalistas.error) {
                failureCallback();
                return;
            }

            const eventosAvulsos = resAvulsas.data.map(item => ({
                id: item.id,
                title: 'Reservado',
                start: item.inicio,
                end: item.fim,
                backgroundColor: '#ef4444'
            }));

            const eventosFixos = resMensalistas.data.map(m => ({
                id: 'fixo_' + m.id,
                title: 'Reservado (Fixo)',
                daysOfWeek: [m.dia_semana],
                startTime: m.hora_inicio,
                endTime: m.hora_fim,
                backgroundColor: '#ef4444'
            }));

            successCallback([...eventosAvulsos, ...eventosFixos]);
        },
        
        select: function(info) {
            reservaAtual = {
                inicio: info.startStr,
                fim: info.endStr
            };

            const dataFormatada = info.start.toLocaleDateString('pt-BR');
            const horaInicio = info.start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            const horaFim = info.end.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

            if (textoReserva && barraPagamento) {
                textoReserva.textContent = `${dataFormatada} • ${horaInicio} às ${horaFim}`;
                barraPagamento.classList.remove('oculto');
            }
        },

        unselect: function() {
            reservaAtual = null;
            if (barraPagamento) {
                barraPagamento.classList.add('oculto');
            }
        },

        // Ajusta automaticamente se o usuário girar a tela do celular
        windowResize: function() {
            if (window.innerWidth < 768) {
                calendar.changeView('timeGridDay');
            } else {
                calendar.changeView('timeGridWeek');
            }
        },
    });

    calendar.render();

        // ==========================================
    // 3. PAGAMENTO E GRAVAÇÃO VINCULADA AO CLIENTE
    // ==========================================
    if (btnConfirmar) {
        btnConfirmar.addEventListener('click', function() {
            if (!reservaAtual) return;

            if (!usuarioLogado) {
                aguardandoLoginParaPagar = true;
                abrirModalAuth('login');
                return;
            }

            const inicio = new Date(reservaAtual.inicio);
            const fim = new Date(reservaAtual.fim);
            const horas = (fim - inicio) / (1000 * 60 * 60);
            const valorTotal = horas * VALOR_POR_HORA;

            modalHorario.textContent = textoReserva.textContent;
            modalValor.textContent = valorTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            modalPagamento.classList.remove('oculto');
        });
    }

    if (fecharModal) {
        fecharModal.addEventListener('click', () => {
            modalPagamento.classList.add('oculto');
        });
    }

    document.querySelectorAll('.aba').forEach(aba => {
        aba.addEventListener('click', () => {
            document.querySelectorAll('.aba').forEach(b => b.classList.remove('ativa'));
            aba.classList.add('ativa');
            const metodo = aba.dataset.metodo;
            document.getElementById('area-pix').classList.toggle('oculto', metodo !== 'pix');
            document.getElementById('area-cartao').classList.toggle('oculto', metodo !== 'cartao');
        });
    });

    if (btnCopiarPix) {
        btnCopiarPix.addEventListener('click', () => {
            const inputPix = document.getElementById('codigo-pix');
            inputPix.select();
            navigator.clipboard.writeText(inputPix.value);
            btnCopiarPix.textContent = 'Copiado!';
            setTimeout(() => btnCopiarPix.textContent = 'Copiar', 2000);
        });
    }

    async function finalizarReservaNoBanco(metodo) {
        if (!reservaAtual || !usuarioLogado) return;

        const inicio = new Date(reservaAtual.inicio);
        const fim = new Date(reservaAtual.fim);
        const horas = (fim - inicio) / (1000 * 60 * 60);
        const valorTotal = horas * VALOR_POR_HORA;

        const { error } = await supabaseClient
            .from('reservas')
            .insert([{
                inicio: reservaAtual.inicio,
                fim: reservaAtual.fim,
                valor: valorTotal,
                metodo_pagamento: metodo,
                status: 'pago',
                user_id: usuarioLogado.id,
                cliente_nome: usuarioLogado.user_metadata?.nome || usuarioLogado.email,
                cliente_telefone: usuarioLogado.user_metadata?.telefone || ''
            }]);

        if (error) {
            alert('Erro ao salvar reserva: ' + error.message);
            return;
        }

        modalPagamento.classList.add('oculto');
        calendar.unselect();
        calendar.refetchEvents();
        alert('Pagamento confirmado e horário vinculado à sua conta!');
    }

    if (btnSimularPix) {
        btnSimularPix.addEventListener('click', () => finalizarReservaNoBanco('pix'));
    }

    if (formCartao) {
        formCartao.addEventListener('submit', (e) => {
            e.preventDefault();
            finalizarReservaNoBanco('cartao');
        });
    }
});



// document.addEventListener('DOMContentLoaded', function() {
//     const SUPABASE_URL = 'https://fgeaimjusnvufagntosz.supabase.co';
//     const SUPABASE_KEY = 'sb_publishable_edednzTH-4ojmbPLpjuI5w_8Z_C-f6I';
//     const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

//     const calendarE1 = document.getElementById('calendario');
//     const barraPagamento = document.getElementById('barra-pagamento');
//     const textoReserva = document.getElementById('texto-reserva');

//     const VALOR_POR_HORA = 100; // Valor da hora da arena
//     const btnConfirmar = document.getElementById('btn-confirmar');
//     const modalPagamento = document.getElementById('modal-pagamento');
//     const fecharModal = document.getElementById('fechar-modal');
//     const modalHorario = document.getElementById('modal-horario');
//     const modalValor = document.getElementById('modal-valor');
//     const btnCopiarPix = document.getElementById('btn-copiar-pix');

//     let reservaAtual = null;

//     const isMobile = window.innerWidth < 768;

//     const calendar = new FullCalendar.Calendar(calendarE1, {
//         initialView: isMobile? 'timeGridDay' : 'timeGridWeek',
//         locale: 'pt-br',
//         slotMinTime: '08:00:00',
//         slotMaxTime: '23:00:00',
//         slotDuration: '00:30:00',
//         allDaySlot: false,
//         selectable: true,
//         selectMirror: true,
//         selectOverlap: false,
//         nowIndicator: true,

//         headerToolbar: {
//             left: 'prev,next today',
//             center: 'title',
//             right: isMobile ? '' : 'timeGridWeek,timeGridDay'
//         },

//         buttonText: {
//             today: 'Hoje',
//             week: 'Semana',
//             day: 'Dia'
//         },

//         selectAllow: function(selectInfo) {
//             return selectInfo.start >= new Date();
//         },

//         events: [
//             {
//                 title: 'Reservado',
//                 start: '2026-12-11T18:00:00',
//                 end: '2026-12-11T20:00:00',
//                 backgroundColor: '#ef4444'
//             },
//             {
//                 title: 'Reservado',
//                 start: '2026-12-11T10:00:00',
//                 end: '2026-12-11T11:00:00',
//                 backgroundColor: '#ef4444'
//             }
//         ],

//         unselectCancel: '#barra-pagamento',

//         select: function(info) {
//             reservaAtual = {
//                 inicio: info.startStr,
//                 fim: info.endStr
//             };

//             const dataFormatada = info.start.toLocaleDateString('pt-BR');
//             const horaInicio = info.start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit'});
//             const horaFim = info.end.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});

//             if(textoReserva && barraPagamento) {
//                 textoReserva.textContent = `${dataFormatada} -- ${horaInicio}  às   ${horaFim}`;
//                 barraPagamento.classList.remove('oculto');
//             }
//         },

//         unselect: function() {
//             reservaAtual = null;
//             if(barraPagamento) {
//                 barraPagamento.classList.add('oculto');
//             }
//         }
//     });

//     calendar.render();

//     if(btnConfirmar) {
//         btnConfirmar.addEventListener('click', async function() {
//             if (!reservaAtual) return;

//             //calcula quantas horas o cliente selecionou
//             const inicio = new Date(reservaAtual.inicio);
//             const fim = new Date(reservaAtual.fim);
//             const horas = (fim - inicio) / (1000 * 60 * 60);
//             const valorTotal = horas * VALOR_POR_HORA;

//             //preenche os dados dentro da tela flutuante
//             modalHorario.textContent = textoReserva.textContent;
//             modalValor.textContent = valorTotal.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});

//             //abre a tela flutuante
//             modalPagamento.classList.remove('oculto');
//         });
//     }

//     //fechar modal
//     if(fecharModal) {
//         fecharModal.addEventListener('click', ()=> {
//             modalPagamento.classList.add('oculto');
//         })
//     }

//     //alternar entre pix e cartão
//     document.querySelectorAll('.aba').forEach(aba => {
//         aba.addEventListener('click', () => {
//             document.querySelectorAll('.aba').forEach(b => b.classList.remove('ativa'));
//             aba.classList.add('ativa');

//             const metodo = aba.dataset.metodo;
//             document.getElementById('area-pix').classList.toggle('oculto', metodo !== 'pix');
//             document.getElementById('area-cartao').classList.toggle('oculto', metodo !== 'cartao');
//         });
//     });

//     if (btnCopiarPix){
//         btnCopiarPix.addEventListener('click', () => {
//             const InputPix = document.getElementById('codigo-pix');
//             InputPix.select();
//             navigator.clipboard.writeText(inputPix.value);
//             btnCopiarPix.textContent = 'Copiado!';
//             setTimeout(() => btnCopiarPix.textContent = 'Copiar', 2000)
//         })
//     }

//         // Pega o botão de simular Pix e o formulário de cartão
//     const btnSimularPix = document.getElementById('btn-simular-pix');
//     const formCartao = document.getElementById('form-cartao');

//     // Salva a reserva no Supabase e atualiza a agenda
//     async function finalizarReservaNoBanco(metodo) {
//         if (!reservaAtual) return;

//         const inicio = new Date(reservaAtual.inicio);
//         const fim = new Date(reservaAtual.fim);
//         const horas = (fim - inicio) / (1000 * 60 * 60);
//         const valorTotal = horas * VALOR_POR_HORA;

//         const { error } = await supabaseClient
//             .from('reservas')
//             .insert([{
//                 inicio: reservaAtual.inicio,
//                 fim: reservaAtual.fim,
//                 valor: valorTotal,
//                 metodo_pagamento: metodo,
//                 status: 'pago'
//             }]);

//         if (error) {
//             alert('Erro ao salvar reserva: ' + error.message);
//             return;
//         }

//         modalPagamento.classList.add('oculto');
//         calendar.unselect();
//         calendar.refetchEvents();
//         alert('Pagamento confirmado e horário reservado!');
//     }

//     if (btnSimularPix) {
//         btnSimularPix.addEventListener('click', () => finalizarReservaNoBanco('pix'));
//     }

//     if (formCartao) {
//         formCartao.addEventListener('submit', (e) => {
//             e.preventDefault();
//             finalizarReservaNoBanco('cartao');
//         });
//     }
// });