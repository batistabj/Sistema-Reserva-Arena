document.addEventListener('DOMContentLoaded', function() {
    const SUPABASE_URL = 'https://fgeaimjusnvufagntosz.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_edednzTH-4ojmbPLpjuI5w_8Z_C-f6I';
    const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

    // DEFINA AQUI O E-MAIL DO DONO DA ARENA (O mesmo que você criou no Supabase)
    const EMAIL_ADMIN = 'jjoaobatistacrj@gmail.com';

    const telaLogin = document.getElementById('tela-login-admin');
    const painelAdmin = document.getElementById('painel-admin');
    const formLogin = document.getElementById('form-admin-login');
    const btnSair = document.getElementById('btn-admin-sair');
    const formMensalista = document.getElementById('form-mensalista');
    const calendarEl = document.getElementById('calendario-admin');

    let calendar = null;

    // Verifica permissão de Admin
    async function checarAcessoAdmin(session) {
        if (session && session.user.email === EMAIL_ADMIN) {
            telaLogin.classList.add('oculto');
            painelAdmin.classList.remove('oculto');
            if (!calendar) iniciarCalendarioAdmin();
        } else {
            if (session) {
                alert('Acesso negado: esta conta não é de administrador.');
                await supabaseClient.auth.signOut();
            }
            telaLogin.classList.remove('oculto');
            painelAdmin.classList.add('oculto');
        }
    }

    supabaseClient.auth.getSession().then(({ data: { session } }) => checarAcessoAdmin(session));
    supabaseClient.auth.onAuthStateChange((_event, session) => checarAcessoAdmin(session));

    // Login do Admin
    formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('admin-email').value;
        const password = document.getElementById('admin-senha').value;

        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) alert('Erro no login: ' + error.message);
    });

    btnSair.addEventListener('click', () => supabaseClient.auth.signOut());

    // Salvar horário fixo (Mensalista)
    formMensalista.addEventListener('submit', async (e) => {
        e.preventDefault();
        const dia_semana = parseInt(document.getElementById('mens-dia').value);
        const hora_inicio = document.getElementById('mens-inicio').value;
        const hora_fim = document.getElementById('mens-fim').value;
        const nome_time = document.getElementById('mens-nome').value;

        const { error } = await supabaseClient
            .from('mensalistas')
            .insert([{ dia_semana, hora_inicio, hora_fim, nome_time }]);

        if (error) {
            alert('Erro ao salvar mensalista: ' + error.message);
            return;
        }

        formMensalista.reset();
        calendar.refetchEvents();
        alert('Horário fixo cadastrado com sucesso!');
    });

    function iniciarCalendarioAdmin() {
        calendar = new FullCalendar.Calendar(calendarEl, {
            initialView: window.innerWidth < 768 ? 'timeGridDay' : 'timeGridWeek',
            locale: 'pt-br',
            slotMinTime: '08:00:00',
            slotMaxTime: '23:00:00',
            slotDuration: '00:30:00',
            allDaySlot: false,
            selectable: true,
            selectOverlap: false,
            nowIndicator: true,

            headerToolbar: {
                left: 'prev,next today',
                center: 'title',
                right: 'timeGridWeek,timeGridDay'
            },
            buttonText: { today: 'Hoje', week: 'Semana', day: 'Dia' },

            // Carrega tanto as reservas avulsas quanto os mensalistas fixos
            events: async function(info, successCallback, failureCallback) {
                const [resAvulsas, resMensalistas] = await Promise.all([
                    supabaseClient.from('reservas').select('*').neq('status', 'cancelado'),
                    supabaseClient.from('mensalistas').select('*')
                ]);

                if (resAvulsas.error || resMensalistas.error) {
                    failureCallback();
                    return;
                }

                // 1. Eventos avulsos (mostra nome e telefone do cliente)
                const eventosAvulsos = resAvulsas.data.map(item => ({
                    id: 'avulso_' + item.id,
                    title: `${item.cliente_nome || 'Bloqueio Admin'} (${item.cliente_telefone || 'Manual'})`,
                    start: item.inicio,
                    end: item.fim,
                    backgroundColor: '#ef4444',
                    extendedProps: { tipo: 'avulso', dbId: item.id }
                }));

                // 2. Eventos fixos semanais (FullCalendar repete automaticamente pelo daysOfWeek!)
                const eventosFixos = resMensalistas.data.map(m => ({
                    id: 'mens_' + m.id,
                    title: `FIXO: ${m.nome_time}`,
                    daysOfWeek: [m.dia_semana],
                    startTime: m.hora_inicio,
                    endTime: m.hora_fim,
                    backgroundColor: '#f59e0b', // Laranja para diferenciar mensalista
                    extendedProps: { tipo: 'mensalista', dbId: m.id }
                }));

                successCallback([...eventosAvulsos, ...eventosFixos]);
            },

            // CLICAR EM HORÁRIO LIVRE: Bloqueia manualmente (ex: manutenção ou reserva no balcão)
            select: async function(info) {
                const motivo = prompt('Digite o nome do cliente ou motivo do bloqueio (ex: Manutenção / Reserva WhatsApp):');
                if (!motivo) {
                    calendar.unselect();
                    return;
                }

                const { error } = await supabaseClient
                    .from('reservas')
                    .insert([{
                        inicio: info.startStr,
                        fim: info.endStr,
                        cliente_nome: motivo,
                        metodo_pagamento: 'balcao',
                        status: 'pago'
                    }]);

                if (error) alert('Erro: ' + error.message);
                calendar.unselect();
                calendar.refetchEvents();
            },

            // CLICAR EM HORÁRIO OCUPADO: Cancela reserva ou remove mensalista
            eventClick: async function(info) {
                const { tipo, dbId } = info.event.extendedProps;
                const confirmar = confirm(`Deseja CANCELAR e liberar este horário?\n\n${info.event.title}`);

                if (!confirmar) return;

                if (tipo === 'avulso') {
                    await supabaseClient.from('reservas').update({ status: 'cancelado' }).eq('id', dbId);
                } else if (tipo === 'mensalista') {
                    await supabaseClient.from('mensalistas').delete().eq('id', dbId);
                }

                calendar.refetchEvents();
                alert('Horário liberado com sucesso!');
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
    }
});
